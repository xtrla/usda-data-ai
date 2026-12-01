/* ================================================================
   agraX — API CLIENT
   Wraps every endpoint from backend/api.py. No invented endpoints.
   Config: set window.AGRAX_API_BASE before including this script,
   or override via localStorage.setItem('agrax_api_base', '...')
   ================================================================ */

const API_BASE = (() => {
  const fromLS = typeof localStorage !== 'undefined' && localStorage.getItem('agrax_api_base');
  if (fromLS) return fromLS.replace(/\/$/, '');
  if (typeof window !== 'undefined' && window.AGRAX_API_BASE) return window.AGRAX_API_BASE.replace(/\/$/, '');
  return 'http://localhost:8000';
})();

async function _fetch(path, { signal } = {}) {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
  }
  return res.json();
}

const api = {
  base: API_BASE,

  // GET / — health
  health: () => _fetch('/'),

  // GET /dates → [{date, count}]
  dates: () => _fetch('/dates'),

  // GET /commodities/by-date/{date} → raw produce_prices rows
  commoditiesByDate: (date) => _fetch(`/commodities/by-date/${encodeURIComponent(date)}`),

  // GET /search?q=&limit=
  search: (q, limit = 100) =>
    _fetch(`/search?q=${encodeURIComponent(q)}&limit=${limit}`),

  // GET /markets → [{market, type, count}]
  markets: () => _fetch('/markets'),

  // GET /reports/current?market_type=&lookback_days=
  // Each market's most recent real report, with lines that haven't printed
  // since tagged is_current:false rather than blended in.
  reportCurrent: (marketType = 'terminal', lookbackDays = 90, market = '') =>
    _fetch(`/reports/current?market_type=${marketType}&lookback_days=${lookbackDays}${market ? '&market=' + encodeURIComponent(market) : ''}`),

  // GET /reports/latest — latest known row per SKU per market, regardless
  // of report date. A market that hasn't printed today still returns its
  // last real price, so no terminal ever renders as empty.
  reportLatest: (marketType = 'terminal', lookbackDays = 90) =>
    _fetch(`/reports/latest?market_type=${encodeURIComponent(marketType)}&lookback_days=${lookbackDays}`),

  // GET /reports/coverage — per-market freshness, for showing "Chicago · Sep 4".
  coverage: (lookbackDays = 90) =>
    _fetch(`/reports/coverage?lookback_days=${lookbackDays}`),

  // GET /reports/terminal?date=&market=&category=
  reportTerminal: (date, { market, category } = {}) => {
    const query = new URLSearchParams();
    if (date) query.set('date', date);
    if (market) query.set('market', market);
    if (category) query.set('category', category);
    return _fetch('/reports/terminal' + (query.size ? '?' + query.toString() : ''));
  },

  // GET /reports/shipping-points?date=
  reportShippingPoints: (date) =>
    _fetch(`/reports/shipping-points${date ? `?date=${encodeURIComponent(date)}` : ''}`),

  // GET /reports/trends?date= — National Trends commentary
  reportTrends: (date) =>
    _fetch(`/reports/trends${date ? `?date=${encodeURIComponent(date)}` : ''}`),

  // Exact archived specification resolved by source row hash.
  history: (params = {}) => {
    const q = Object.entries(params)
      .filter(([, v]) => v != null)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    return _fetch(`/history${q ? `?${q}` : ''}`);
  },

  // GET /recalls?days=&commodity=
  recalls: (commodity = null, days = 120) =>
    _fetch(`/recalls?days=${days}` + (commodity ? `&commodity=${encodeURIComponent(commodity)}` : '')),

  // GET /recalls/commodities?days=
  recallsByCommodity: (days = 120) => _fetch(`/recalls/commodities?days=${days}`),

  // GET /movement/latest
  movementLatest: () => _fetch('/movement/latest'),

  // GET /movement/commodity/{commodity}?days=
  movementForCommodity: (commodity, days = 30) =>
    _fetch(`/movement/commodity/${encodeURIComponent(commodity)}?days=${days}`),

  // GET /movement/summary/{date}
  movementSummary: (date) => _fetch(`/movement/summary/${encodeURIComponent(date)}`),

  // GET /stats → {total_records, commodities, markets, dates}
  stats: () => _fetch('/stats'),

  // GET /market-summary?market=&date=
  marketSummary: (market, date) => {
    const params = [];
    if (market) params.push(`market=${encodeURIComponent(market)}`);
    if (date) params.push(`date=${encodeURIComponent(date)}`);
    return _fetch(`/market-summary${params.length ? '?' + params.join('&') : ''}`);
  },

  // GET /wow?market= — week-over-week price changes per commodity
  wow: (market) =>
    _fetch(`/wow${market ? `?market=${encodeURIComponent(market)}` : ''}`),

  // GET /movers?market=&limit= — biggest movers with representative SKU
  movers: (market, limit = 6) =>
    _fetch(`/movers?market=${encodeURIComponent(market || 'New York')}&limit=${limit}`),

  // GET /story?market= — AI-generated story of the day
  story: (market) =>
    _fetch(`/story${market ? `?market=${encodeURIComponent(market)}` : ''}`),
};

// Expose globally for non-module scripts
if (typeof window !== 'undefined') window.agraxAPI = api;
