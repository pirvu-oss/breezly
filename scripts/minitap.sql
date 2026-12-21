create or replace function plan(int) returns void language sql as $$ select $$;
create or replace function finish() returns setof text language sql as $$ select 'done'::text $$;
create or replace function ok(b boolean, d text) returns text language plpgsql as $$ begin if b is not true then raise exception 'NOT OK: %', d; end if; return 'ok - '||d; end $$;
create or replace function is(a anyelement, b anyelement, d text) returns text language plpgsql as $$ begin if a is distinct from b then raise exception 'NOT OK: % (got %, want %)', d, a, b; end if; return 'ok - '||d; end $$;
create or replace function lives_ok(q text, d text) returns text language plpgsql as $$ begin execute q; return 'ok - '||d; end $$;
create or replace function throws_ok(q text, code text, msg text, d text) returns text language plpgsql as $$
begin execute q; raise exception 'NOT OK (no error): %', d;
exception when others then if sqlerrm like 'NOT OK%' then raise; end if;
  if code is not null and sqlstate <> code then raise exception 'NOT OK: % (sqlstate %: %)', d, sqlstate, sqlerrm; end if; return 'ok - '||d; end $$;

create or replace function isnt(a anyelement, b anyelement, d text) returns text language plpgsql as $$ begin if a is not distinct from b then raise exception 'NOT OK: %', d; end if; return 'ok - '||d; end $$;
create or replace function isnt(a timestamptz, b unknown, d text) returns text language plpgsql as $$ begin if a is null then raise exception 'NOT OK: %', d; end if; return 'ok - '||d; end $$;
create or replace function is(a text, b unknown, d text) returns text language plpgsql as $$ begin if a is distinct from b::text then raise exception 'NOT OK: % (got %, want %)', d, a, b; end if; return 'ok - '||d; end $$;
create or replace function throws_ok(q text, code text, d text) returns text language sql as $$ select throws_ok(q, code, null, d) $$;
create or replace function throws_ok(q text, d text) returns text language sql as $$ select throws_ok(q, null, null, d) $$;
create or replace function results_eq(a text, b text, d text) returns text language plpgsql as $$ declare x text; y text; begin execute 'select array_agg(t::text) from ('||a||') t' into x; execute 'select array_agg(t::text) from ('||b||') t' into y; if x is distinct from y then raise exception 'NOT OK: % (% vs %)', d, x, y; end if; return 'ok - '||d; end $$;
create or replace function is_empty(q text, d text) returns text language plpgsql as $$ declare n int; begin execute 'select count(*) from ('||q||') t' into n; if n>0 then raise exception 'NOT OK: %', d; end if; return 'ok - '||d; end $$;
