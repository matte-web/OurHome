-- Chat condivisa tra i membri di ogni casa.

begin;

create table public.chat_messages (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households (id) on delete cascade,
    sender_id uuid not null,
    body text not null check (length(btrim(body)) between 1 and 2000),
    created_at timestamptz not null default now()
);

create index chat_messages_household_created_idx
    on public.chat_messages (household_id, created_at desc);

alter table public.chat_messages enable row level security;

revoke all on public.chat_messages from anon, public;
grant select on public.chat_messages to authenticated;
grant insert (household_id, sender_id, body) on public.chat_messages to authenticated;

create policy "Household members can read chat messages"
    on public.chat_messages for select to authenticated
    using (public.is_household_member(household_id));

create policy "Household members can send chat messages as themselves"
    on public.chat_messages for insert to authenticated
    with check (
        sender_id = (select auth.uid())
        and public.is_household_member(household_id)
    );

-- Abilita la consegna in tempo reale dei nuovi messaggi a chi è nella casa.
do $$
begin
    if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
        create publication supabase_realtime;
    end if;

    if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'chat_messages'
    ) then
        alter publication supabase_realtime add table public.chat_messages;
    end if;
end;
$$;

commit;
