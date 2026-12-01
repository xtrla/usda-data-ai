-- Aggregate terminal coverage inside PostgreSQL instead of transferring
-- every matching quote to the API. Run in Supabase before promoting the API
-- if possible; the API retains its old path when the RPC isn't installed.
BEGIN;
CREATE OR REPLACE FUNCTION public.terminal_report_coverage(since_date date)
RETURNS TABLE (market text, latest_date date, rows bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT p.market::text, max(p.report_date), count(*)
    FROM public.produce_prices AS p
    WHERE p.market_type = 'terminal'
      AND p.report_date >= since_date
      AND nullif(p.market, '') IS NOT NULL
    GROUP BY p.market
    ORDER BY p.market
$$;
REVOKE ALL ON FUNCTION public.terminal_report_coverage(date)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.terminal_report_coverage(date) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
