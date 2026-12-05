-- Grant schema/table/function privileges to service_role and authenticated roles
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all privileges on all tables in schema public to postgres, service_role;
grant all privileges on all sequences in schema public to postgres, service_role;
grant execute on all functions in schema public to postgres, authenticated, service_role;
grant select on all tables in schema public to authenticated;
