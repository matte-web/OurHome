-- Aggiunge un nome personale indipendente per ogni casa.

begin;

alter table public.household_members
    add column display_name text;

update public.household_members as member
   set display_name = left(btrim(profile.display_name), 60)
  from public.profiles as profile
 where profile.id = member.user_id;

update public.household_members
   set display_name = 'Coinquilino'
 where display_name is null or length(btrim(display_name)) = 0;

alter table public.household_members
    alter column display_name set not null,
    add constraint household_members_display_name_not_empty
        check (length(btrim(display_name)) between 1 and 60);

-- Quando un utente entra in una nuova casa, usa il suo nome account come valore iniziale.
create function public.set_household_member_display_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.display_name is null or length(btrim(new.display_name)) = 0 then
        select profile.display_name
          into new.display_name
          from public.profiles as profile
         where profile.id = new.user_id;
    end if;

    new.display_name := coalesce(nullif(left(btrim(new.display_name), 60), ''), 'Coinquilino');
    return new;
end;
$$;

revoke all on function public.set_household_member_display_name() from public, anon, authenticated;

create trigger set_household_member_display_name_before_insert
    before insert on public.household_members
    for each row execute function public.set_household_member_display_name();

-- Gli utenti possono modificare solo il proprio nome nella casa attiva.
revoke update on public.household_members from authenticated;
grant update (display_name) on public.household_members to authenticated;

create policy "Members can update their own household display name"
    on public.household_members for update to authenticated
    using (user_id = auth.uid() and left_at is null)
    with check (user_id = auth.uid() and left_at is null);

commit;
