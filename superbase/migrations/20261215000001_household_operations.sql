-- Operazioni atomiche per spese e gestione dei membri della casa.

begin;

create function public.create_expense_with_shares(
    p_household_id uuid,
    p_description text,
    p_amount_cents bigint,
    p_paid_by uuid,
    p_expense_date date,
    p_share_user_ids uuid[]
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
    new_expense_id uuid;
    share_count integer;
    unique_count integer;
    valid_count integer;
    base_share bigint;
    extra_cents bigint;
    share_user_id uuid;
    position integer := 0;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '42501';
    end if;
    if not public.is_household_member(p_household_id) then
        raise exception 'Not a member of this household' using errcode = '42501';
    end if;
    if p_description is null or length(btrim(p_description)) = 0 then
        raise exception 'Expense description is required' using errcode = '22023';
    end if;
    if p_amount_cents is null or p_amount_cents < 1 then
        raise exception 'Expense amount must be positive' using errcode = '22023';
    end if;
    if p_share_user_ids is null or cardinality(p_share_user_ids) = 0 then
        raise exception 'At least one person must share the expense' using errcode = '22023';
    end if;

    share_count := cardinality(p_share_user_ids);
    select count(distinct selected.user_id)::integer
      into unique_count
      from unnest(p_share_user_ids) as selected(user_id);
    if unique_count <> share_count then
        raise exception 'Share participants must be unique' using errcode = '22023';
    end if;
    if p_amount_cents < share_count then
        raise exception 'Amount is too small to create a positive share for everyone' using errcode = '22023';
    end if;

    select count(*)::integer
      into valid_count
      from unnest(p_share_user_ids) as selected(user_id)
      join public.household_members as member
        on member.household_id = p_household_id
       and member.user_id = selected.user_id
       and member.left_at is null;
    if valid_count <> share_count then
        raise exception 'Every participant must be an active household member' using errcode = '22023';
    end if;

    if not exists (
        select 1 from public.household_members as member
        where member.household_id = p_household_id
          and member.user_id = p_paid_by
          and member.left_at is null
    ) then
        raise exception 'The payer must be an active household member' using errcode = '22023';
    end if;

    insert into public.expenses (household_id, description, amount_cents, paid_by, expense_date, created_by)
    values (p_household_id, btrim(p_description), p_amount_cents, p_paid_by, p_expense_date, auth.uid())
    returning id into new_expense_id;

    base_share := p_amount_cents / share_count;
    extra_cents := p_amount_cents % share_count;
    foreach share_user_id in array p_share_user_ids loop
        position := position + 1;
        insert into public.expense_shares (household_id, expense_id, user_id, share_cents)
        values (
            p_household_id,
            new_expense_id,
            share_user_id,
            base_share + case when position <= extra_cents then 1 else 0 end
        );
    end loop;

    return new_expense_id;
end;
$$;

create function public.add_household_member_by_email(p_household_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    target_user_id uuid;
begin
    if auth.uid() is null or not public.is_household_owner(p_household_id) then
        raise exception 'Only a household owner can add members' using errcode = '42501';
    end if;

    select account.id into target_user_id
      from auth.users as account
     where lower(account.email) = lower(btrim(p_email))
       and account.email_confirmed_at is not null;

    if target_user_id is null then
        raise exception 'No confirmed OurHome account was found for this email' using errcode = 'P0002';
    end if;

    insert into public.household_members (household_id, user_id, role, left_at)
    values (p_household_id, target_user_id, 'member', null)
    on conflict (household_id, user_id) do update
        set left_at = null
        where public.household_members.left_at is not null;

    return target_user_id;
end;
$$;

create function public.remove_household_member(p_household_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not public.is_household_owner(p_household_id) then
        raise exception 'Only a household owner can remove members' using errcode = '42501';
    end if;
    if p_user_id = auth.uid() then
        raise exception 'The owner cannot remove themselves' using errcode = '22023';
    end if;

    update public.household_members
       set left_at = now()
     where household_id = p_household_id
       and user_id = p_user_id
       and role <> 'owner'
       and left_at is null;
end;
$$;

revoke all on function public.create_expense_with_shares(uuid, text, bigint, uuid, date, uuid[]) from public, anon;
revoke all on function public.add_household_member_by_email(uuid, text) from public, anon;
revoke all on function public.remove_household_member(uuid, uuid) from public, anon;
grant execute on function public.create_expense_with_shares(uuid, text, bigint, uuid, date, uuid[]) to authenticated;
grant execute on function public.add_household_member_by_email(uuid, text) to authenticated;
grant execute on function public.remove_household_member(uuid, uuid) to authenticated;

commit;
