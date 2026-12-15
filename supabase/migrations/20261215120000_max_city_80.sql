-- Cities can now grow to 80×80 (was 50×50). The profiles check constraint calls this function, so it follows along.
create or replace function public.max_city_size()
returns integer language sql immutable set search_path = '' as $$ select 80 $$;
