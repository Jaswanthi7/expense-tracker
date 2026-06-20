-- Functional smoke test exercised against the local stub DB.
\set ON_ERROR_STOP on

-- 1) Creating an auth user auto-provisions a profile (handle_new_user trigger).
insert into auth.users (id, email, raw_user_meta_data)
values ('11111111-1111-1111-1111-111111111111', 'alice@example.com',
        '{"full_name":"Alice"}'::jsonb);
insert into auth.users (id, email, raw_user_meta_data)
values ('22222222-2222-2222-2222-222222222222', 'bob@example.com', '{}'::jsonb);

do $$
begin
  assert (select count(*) from public.profiles) = 2, 'expected 2 auto-created profiles';
  assert (select full_name from public.profiles
          where id = '11111111-1111-1111-1111-111111111111') = 'Alice',
         'full_name not copied from metadata';
end $$;

-- 2) System default categories/subcategories were seeded.
do $$
begin
  assert (select count(*) from public.categories where user_id is null) >= 15,
         'system categories missing';
  assert (select count(*) from public.subcategories where user_id is null) >= 9,
         'system subcategories missing';
end $$;

-- 3) A user can create a private category + transaction.
insert into public.categories (id, user_id, name, kind)
values ('aaaaaaaa-0000-0000-0000-000000000001',
        '11111111-1111-1111-1111-111111111111', 'My Coffee Budget', 'expense');

insert into public.transactions (user_id, category_id, kind, amount, occurred_on)
values ('11111111-1111-1111-1111-111111111111',
        'aaaaaaaa-0000-0000-0000-000000000001', 'expense', 4.50, current_date);

-- 4) Integrity trigger rejects a subcategory that belongs to a different category.
do $$
declare ok boolean := false;
begin
  begin
    insert into public.transactions (user_id, category_id, subcategory_id, kind, amount)
    values ('11111111-1111-1111-1111-111111111111',
            'aaaaaaaa-0000-0000-0000-000000000001',
            (select id from public.subcategories where user_id is null limit 1),
            'expense', 1.00);
  exception when others then
    ok := true;  -- expected: subcategory does not belong to category
  end;
  assert ok, 'integrity trigger did NOT reject mismatched subcategory';
end $$;

-- 5) RLS isolation: as Bob, Alice's transaction must be invisible.
--    Must run inside a transaction so SET LOCAL role/GUC take effect, and as a
--    non-superuser role (superusers bypass RLS).
begin;
  set local role authenticated;  -- emulate Supabase authenticated role
  set local "request.jwt.claim.sub" = '22222222-2222-2222-2222-222222222222';
  do $$
  begin
    assert (select count(*) from public.transactions) = 0,
           'RLS leak: Bob can see Alice transactions';
    assert (select count(*) from public.categories where user_id is not null) = 0,
           'RLS leak: Bob can see Alice private categories';
    assert (select count(*) from public.categories where user_id is null) >= 15,
           'RLS broke: Bob cannot see shared system categories';
  end $$;
commit;
reset role;

select 'ALL FUNCTIONAL TESTS PASSED' as result;
