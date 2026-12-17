-- Security audit queries. Run in the SQL editor; every query must return the expected result.

-- 1. Tables without RLS (expect 0 rows)
select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- 2. Who can execute the exam functions (expect: false, false, true)
select has_function_privilege('anon', 'public.start_attempt(uuid,uuid)', 'execute') as anon_start,
       has_function_privilege('authenticated', 'public.submit_attempt(uuid,uuid,uuid,jsonb,jsonb,text,int)', 'execute') as auth_submit,
       has_function_privilege('service_role', 'public.submit_attempt(uuid,uuid,uuid,jsonb,jsonb,text,int)', 'execute') as svc_submit;

-- 3. Policies that would let a student read sensitive tables (expect rows only for admin policies)
select tablename, policyname, qual from pg_policies
 where schemaname = 'public' and tablename in ('domains','drive_domains','questions','attempt_answers','attempt_logs');
