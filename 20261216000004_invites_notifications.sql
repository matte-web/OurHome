-- Codici di invito, uscita dalla casa e notifiche in tempo reale.
begin;

alter table public.households add column invite_code text unique;
alter table public.activities add column due_time time;

create function public.make_invite_code()
returns text language plpgsql volatile set search_path = '' as $$
declare candidate text;
begin
  loop
    candidate := upper(substr(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 16));
    exit when not exists (select 1 from public.households where invite_code = candidate);
  end loop;
  return candidate;
end;
$$;

update public.households set invite_code = public.make_invite_code() where invite_code is null;
alter table public.households alter column invite_code set default public.make_invite_code();
alter table public.households alter column invite_code set not null;

create table public.household_notifications (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index household_notifications_recipient_idx on public.household_notifications(recipient_id, created_at desc);
alter table public.household_notifications enable row level security;
revoke all on public.household_notifications from anon, public;
grant select, update on public.household_notifications to authenticated;
create policy "Users read their notifications" on public.household_notifications for select to authenticated using (recipient_id = auth.uid());
create policy "Users mark their notifications read" on public.household_notifications for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

create function public.join_household_by_code(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select id into target from public.households where invite_code = upper(btrim(p_code));
  if target is null then raise exception 'Invalid invitation code' using errcode = 'P0002'; end if;
  insert into public.household_members(household_id,user_id,role,left_at)
  values(target,auth.uid(),'member',null)
  on conflict(household_id,user_id) do update set left_at = null, joined_at = now()
   where public.household_members.left_at is not null;
  return target;
end;
$$;

create function public.leave_household(p_household_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare is_owner boolean; successor uuid;
begin
  if auth.uid() is null or not public.is_household_member(p_household_id) then
    raise exception 'Not a member of this household' using errcode = '42501';
  end if;
  select role = 'owner' into is_owner from public.household_members
   where household_id=p_household_id and user_id=auth.uid() and left_at is null;
  if is_owner then
    select user_id into successor from public.household_members
     where household_id=p_household_id and user_id<>auth.uid() and left_at is null
     order by joined_at limit 1;
    if successor is null then raise exception 'Create or invite another member before leaving this household' using errcode = '22023'; end if;
    update public.household_members set role='member' where household_id=p_household_id and user_id=auth.uid();
    update public.household_members set role='owner' where household_id=p_household_id and user_id=successor;
  end if;
  update public.household_members set left_at=now() where household_id=p_household_id and user_id=auth.uid();
end;
$$;

create function public.notify_household_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare hid uuid; actor uuid; actor_name text; verb text; subject text;
begin
  if tg_op='DELETE' then hid:=old.household_id; actor:=auth.uid();
  else hid:=new.household_id; actor:=auth.uid(); end if;
  if tg_table_name='activities' then
    subject:=case when tg_op='DELETE' then old.title else new.title end;
    verb:=case when tg_op='INSERT' then 'ha aggiunto l’attività' when tg_op='UPDATE' then 'ha aggiornato l’attività' else 'ha eliminato l’attività' end;
  elsif tg_table_name='expenses' then
    subject:=case when tg_op='DELETE' then old.description else new.description end;
    verb:=case when tg_op='INSERT' then 'ha aggiunto una spesa' when tg_op='UPDATE' then 'ha aggiornato una spesa' else 'ha eliminato una spesa' end;
  elsif tg_table_name='cleaning_tasks' then
    subject:=case when tg_op='DELETE' then old.task else new.task end;
    verb:=case when tg_op='INSERT' then 'ha aggiunto una pulizia' when tg_op='UPDATE' then 'ha aggiornato una pulizia' else 'ha eliminato una pulizia' end;
  elsif tg_table_name='chat_messages' then
    subject:=case when tg_op='DELETE' then old.body else new.body end;
    verb:='ha scritto in chat';
  elsif tg_table_name='expense_shares' then
    subject:='una quota di spesa';
    verb:=case when tg_op='INSERT' then 'ha aggiunto' when tg_op='UPDATE' then 'ha aggiornato' else 'ha rimosso' end;
  elsif tg_table_name='household_members' then
    subject:='un membro della casa';
    verb:=case when tg_op='INSERT' then 'ha aggiunto un membro' else 'ha aggiornato i membri della casa' end;
  else
    return new;
  end if;
  select display_name into actor_name from public.household_members
   where household_id=hid and user_id=actor;
  actor_name := coalesce(actor_name, 'Un coinquilino');
  insert into public.household_notifications(household_id,recipient_id,actor_id,message)
  select hid,m.user_id,actor,actor_name||' '||verb||': '||left(subject,100)
    from public.household_members m where m.household_id=hid and m.left_at is null and m.user_id is distinct from actor;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;

create trigger notify_activity_change after insert or update or delete on public.activities for each row execute function public.notify_household_change();
create trigger notify_expense_change after insert or update or delete on public.expenses for each row execute function public.notify_household_change();
create trigger notify_cleaning_change after insert or update or delete on public.cleaning_tasks for each row execute function public.notify_household_change();
create trigger notify_chat_change after insert on public.chat_messages for each row execute function public.notify_household_change();
create trigger notify_share_change after insert or update or delete on public.expense_shares for each row execute function public.notify_household_change();
create trigger notify_members_change after insert or update on public.household_members for each row execute function public.notify_household_change();

revoke all on function public.join_household_by_code(text) from public, anon;
revoke all on function public.leave_household(uuid) from public, anon;
grant execute on function public.join_household_by_code(text) to authenticated;
grant execute on function public.leave_household(uuid) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication where pubname='supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='household_notifications') then
    alter publication supabase_realtime add table public.household_notifications;
  end if;
end $$;
commit;
