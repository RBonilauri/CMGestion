-- Imitation minimale de Supabase pour tester les migrations en local (Postgres 16).
create role authenticated nologin;
create role anon nologin;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid $$;
grant usage on schema auth to authenticated;
grant usage on schema public to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
alter default privileges in schema public grant all on sequences to authenticated;
-- pg_net imité : les appels sont journalisés dans net.calls.
create schema net;
create table net.calls (id serial, url text, body jsonb, timeout int);
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int default 5000) returns bigint language sql as $$
  insert into net.calls (url, body, timeout) values (url, body, timeout_milliseconds) returning id::bigint $$;
