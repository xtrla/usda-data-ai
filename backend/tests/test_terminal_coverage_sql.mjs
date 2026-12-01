// Set PGLITE_MODULE to @electric-sql/pglite/dist/index.js if not installed locally.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db=new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE TABLE public.produce_prices(market text, market_type text, report_date date);
  GRANT SELECT ON public.produce_prices TO service_role;
  INSERT INTO public.produce_prices VALUES
    ('New York', 'terminal', '2026-11-29'),
    ('New York', 'terminal', '2026-11-30'),
    ('Boston', 'terminal', '2026-11-30'),
    ('Boston', 'terminal', '2026-11-28'),
    ('Boston', 'shipping_point', '2026-12-01'),
    (NULL, 'terminal', '2026-11-30'),
    ('', 'terminal', '2026-11-30');
`);
await db.exec(readFileSync(new URL('../migrations/011_terminal_report_coverage.sql',import.meta.url),'utf8'));
for(const role of ['anon','authenticated','service_role']){
  const {rows}=await db.query("SELECT has_function_privilege($1, 'public.terminal_report_coverage(date)', 'EXECUTE') AS allowed",[role]);
  assert.equal(rows[0].allowed,role==='service_role');
}
await db.exec('SET ROLE service_role');
const {rows}=await db.query("SELECT market, latest_date::text, rows::int FROM public.terminal_report_coverage('2026-11-29')");
assert.deepEqual(rows,[
  {market:'Boston', latest_date:'2026-11-30', rows:1},
  {market:'New York', latest_date:'2026-11-30', rows:2},
]);
await db.close();
console.log('PASS coverage SQL groups, counts, honors cutoff and restricts execution');
