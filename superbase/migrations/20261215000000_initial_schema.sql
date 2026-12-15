-- Schema iniziale OurHome per Supabase / PostgreSQL.
-- Le credenziali degli utenti sono gestite da Supabase Auth, mai da queste tabelle.

begin;

create table public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    display_name text not null default 'Nuovo coinquilino',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint profiles_display_name_not_empty check (length(btrim(display_name)) > 0)
);

create table public.households (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    created_by uuid references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint households_name_not_empty check (length(btrim(name)) between 1 and 100)
);

create table public.household_members (
    household_id uuid not null references public.households (id) on delete cascade,
    user_id uuid not null references public.profiles (id) on delete cascade,
    role text not null default 'member' check (role in ('owner', 'member')),
    joined_at timestamptz not null default now(),
    left_at timestamptz,
    primary key (household_id, user_id)
);

-- Le funzioni SECURITY DEFINER evitano ricorsioni nelle policy RLS.
create function public.is_household_member(target_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.household_members as member
        where member.household_id = target_household_id
          and member.user_id = auth.uid()
          and member.left_at is null
    );
$$;

create function public.is_household_owner(target_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.household_members as member
        where member.household_id = target_household_id
          and member.user_id = auth.uid()
          and member.role = 'owner'
          and member.left_at is null
    );
$$;

create function public.shares_household_with(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.household_members as my_membership
        join public.household_members as their_membership
          on their_membership.household_id = my_membership.household_id
        where my_membership.user_id = auth.uid()
          and my_membership.left_at is null
          and their_membership.user_id = target_user_id
          and their_membership.left_at is null
    );
$$;

revoke all on function public.is_household_member(uuid) from public, anon;
revoke all on function public.is_household_owner(uuid) from public, anon;
revoke all on function public.shares_household_with(uuid) from public, anon;
grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.is_household_owner(uuid) to authenticated;
grant execute on function public.shares_household_with(uuid) to authenticated;

-- Crea il profilo applicativo alla registrazione Auth.
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, display_name)
    values (
        new.id,
        coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), 'Nuovo coinquilino')
    )
    on conflict (id) do nothing;
    return new;
end;
$$;

create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_auth_user();

-- Chi crea una casa ne diventa automaticamente proprietario.
create function public.add_household_creator_as_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.created_by is not null then
        insert into public.household_members (household_id, user_id, role)
        values (new.id, new.created_by, 'owner');
    end if;
    return new;
end;
$$;

create trigger on_household_created
    after insert on public.households
    for each row execute function public.add_household_creator_as_owner();

create table public.activities (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households (id) on delete cascade,
    title text not null,
    assigned_to uuid,
    due_on date,
    is_done boolean not null default false,
    created_by uuid references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint activities_title_not_empty check (length(btrim(title)) between 1 and 200),
    constraint activities_assignee_is_member foreign key (household_id, assigned_to)
        references public.household_members (household_id, user_id) on delete set null (assigned_to)
);

create table public.cleaning_tasks (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households (id) on delete cascade,
    room text not null,
    task text not null,
    assigned_to uuid,
    frequency_days integer not null default 7,
    last_done date,
    created_by uuid references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint cleaning_room_not_empty check (length(btrim(room)) between 1 and 100),
    constraint cleaning_task_not_empty check (length(btrim(task)) between 1 and 200),
    constraint cleaning_frequency_positive check (frequency_days > 0),
    constraint cleaning_assignee_is_member foreign key (household_id, assigned_to)
        references public.household_members (household_id, user_id) on delete set null (assigned_to)
);

create table public.expenses (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households (id) on delete cascade,
    description text not null,
    amount_cents bigint not null check (amount_cents > 0),
    paid_by uuid,
    expense_date date not null default current_date,
    created_by uuid references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint expenses_description_not_empty check (length(btrim(description)) between 1 and 200),
    constraint expenses_payer_is_member foreign key (household_id, paid_by)
        references public.household_members (household_id, user_id) on delete set null (paid_by),
    unique (id, household_id)
);

-- Una riga per persona coinvolta nella divisione di una spesa.
-- paid_at valorizzato significa che la quota è stata saldata.
create table public.expense_shares (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null,
    expense_id uuid not null,
    user_id uuid not null,
    share_cents bigint not null check (share_cents > 0),
    paid_at timestamptz,
    created_at timestamptz not null default now(),
    constraint expense_shares_expense_same_household foreign key (expense_id, household_id)
        references public.expenses (id, household_id) on delete cascade,
    constraint expense_shares_member_same_household foreign key (household_id, user_id)
        references public.household_members (household_id, user_id) on delete cascade,
    unique (expense_id, user_id)
);

create index household_members_user_active_idx
    on public.household_members (user_id, household_id) where left_at is null;
create index activities_household_created_idx on public.activities (household_id, created_at desc);
create index cleaning_tasks_household_idx on public.cleaning_tasks (household_id);
create index expenses_household_date_idx on public.expenses (household_id, expense_date desc);
create index expense_shares_household_user_idx on public.expense_shares (household_id, user_id);

-- Attiva Row Level Security su tutte le tabelle esposte all'applicazione.
alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.activities enable row level security;
alter table public.cleaning_tasks enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;

-- I privilegi SQL permettono l'accesso API; RLS qui sotto limita le righe visibili.
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.households to authenticated;
grant select, insert, update, delete on public.household_members to authenticated;
grant select, insert, update, delete on public.activities to authenticated;
grant select, insert, update, delete on public.cleaning_tasks to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.expense_shares to authenticated;

create policy "Users can read their own or housemates' profiles"
    on public.profiles for select to authenticated
    using (id = auth.uid() or public.shares_household_with(id));
create policy "Users can update their own profile"
    on public.profiles for update to authenticated
    using (id = auth.uid()) with check (id = auth.uid());

create policy "Members can read their households"
    on public.households for select to authenticated
    using (public.is_household_member(id));
create policy "Authenticated users can create a household for themselves"
    on public.households for insert to authenticated
    with check (created_by = auth.uid());
create policy "Owners can update their households"
    on public.households for update to authenticated
    using (public.is_household_owner(id))
    with check (public.is_household_owner(id));
create policy "Owners can delete their households"
    on public.households for delete to authenticated
    using (public.is_household_owner(id));

create policy "Members can read household memberships"
    on public.household_members for select to authenticated
    using (public.is_household_member(household_id));

create policy "Members can read household activities"
    on public.activities for select to authenticated
    using (public.is_household_member(household_id));
create policy "Members can create household activities"
    on public.activities for insert to authenticated
    with check (public.is_household_member(household_id) and (created_by is null or created_by = auth.uid()));
create policy "Members can update household activities"
    on public.activities for update to authenticated
    using (public.is_household_member(household_id))
    with check (public.is_household_member(household_id));
create policy "Members can delete household activities"
    on public.activities for delete to authenticated
    using (public.is_household_member(household_id));

create policy "Members can read household cleaning tasks"
    on public.cleaning_tasks for select to authenticated
    using (public.is_household_member(household_id));
create policy "Members can create household cleaning tasks"
    on public.cleaning_tasks for insert to authenticated
    with check (public.is_household_member(household_id) and (created_by is null or created_by = auth.uid()));
create policy "Members can update household cleaning tasks"
    on public.cleaning_tasks for update to authenticated
    using (public.is_household_member(household_id))
    with check (public.is_household_member(household_id));
create policy "Members can delete household cleaning tasks"
    on public.cleaning_tasks for delete to authenticated
    using (public.is_household_member(household_id));

create policy "Members can read household expenses"
    on public.expenses for select to authenticated
    using (public.is_household_member(household_id));
create policy "Members can create household expenses"
    on public.expenses for insert to authenticated
    with check (public.is_household_member(household_id) and (created_by is null or created_by = auth.uid()));
create policy "Members can update household expenses"
    on public.expenses for update to authenticated
    using (public.is_household_member(household_id))
    with check (public.is_household_member(household_id));
create policy "Members can delete household expenses"
    on public.expenses for delete to authenticated
    using (public.is_household_member(household_id));

create policy "Members can read expense shares"
    on public.expense_shares for select to authenticated
    using (public.is_household_member(household_id));
create policy "Members can create expense shares"
    on public.expense_shares for insert to authenticated
    with check (public.is_household_member(household_id));
create policy "Users can mark their own shares paid; owners can correct them"
    on public.expense_shares for update to authenticated
    using (user_id = auth.uid() or public.is_household_owner(household_id))
    with check (public.is_household_member(household_id));
create policy "Owners can remove expense shares"
    on public.expense_shares for delete to authenticated
    using (public.is_household_owner(household_id));

commit;
