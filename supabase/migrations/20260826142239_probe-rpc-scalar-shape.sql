-- Throwaway diagnostic: confirm the JSON envelope PostgREST RPC returns for
-- a scalar-returning function, to validate the Dart client's `result as
-- String` cast against join_classroom_by_code(). Dropped in the next
-- migration once confirmed.
CREATE OR REPLACE FUNCTION public.__probe_scalar__()
RETURNS TEXT
LANGUAGE sql
AS $$ SELECT 'hello'::text $$;

GRANT EXECUTE ON FUNCTION public.__probe_scalar__() TO authenticated;
