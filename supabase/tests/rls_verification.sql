-- Run this verification script in Supabase SQL Editor after migrations
-- Verifies RLS is enabled on all 13 core tables and face_profiles has zero client grants.

select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

-- Expected: ZERO rows returned for face_profiles grants to anon or authenticated
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'face_profiles'
  and grantee in ('anon', 'authenticated');
