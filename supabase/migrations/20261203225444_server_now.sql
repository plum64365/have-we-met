-- The database's clock, in milliseconds since the epoch. Every device in a room measures how far
-- its own clock is from this one, so timed games (Habet's turn clock) read the same everywhere.
-- clock_timestamp() is the real time at the call, not the start of the transaction like now().
create or replace function public.server_now()
returns double precision
language sql
volatile
as $$ select extract(epoch from clock_timestamp()) * 1000 $$;

grant execute on function public.server_now() to anon, authenticated;
