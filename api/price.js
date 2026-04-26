const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

/* ── Twelve Data (primary when API key provided) ──────────────── */
async function fetchTwelveData(ticker, apiKey) {
  try {
    const sym = encodeURIComponent(ticker);
    const r = await fetch(`https://api.twelvedata.com/quote?symbol=${sym}&apikey=${apiKey}`);
    if (!r.ok) return null;
    const d = await r.json();
    /* Twelve Data returns { code: 400 } for bad symbols */
    if (d.code || d.status === 'error' || !d.close) return null;
    const price = parseFloat(d.close);
    if (!price || isNaN(price)) return null;
    return { price, currency: d.currency || 'USD' };
  } catch { return null; }
}

/* ── Stooq CSV (free, no auth — works intermittently) ─────────── */
function toStooqTicker(t) {
  const u = t.toUpperCase();
  const map = { '^GSPC': '^spx', '^DJI': '^dji', '^IXIC': '^ndq', '^TNX': '10us.b', '^VIX': '^vix', '^RUT': '^rus' };
  if (map[u]) return map[u];
  if (u.startsWith('^')) return null;
  return u.toLowerCase() + '.us';
}

async function fetchStooq(ticker) {
  const st = toStooqTicker(ticker);
  if (!st) return null;
  try {
    const r = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(st)}&i=d`, {
      headers: { 'User-Agent': UA, 'Accept': 'text/plain,*/*' },
    });
    if (!r.ok) return null;
    const text = await r.text();
    const lines = text.trim().split('\n').filter(Boolean);
    if (lines.length < 2 || !lines[0].toLowerCase().startsWith('date')) return null;
    const last = lines[lines.length - 1].split(',');
    const close = parseFloat(last[4]);
    if (!close || isNaN(close)) return null;
    const currency = st.endsWith('.de') || st.endsWith('.nl') || st.endsWith('.pa') ? 'EUR' : 'USD';
    return { price: close, currency };
  } catch { return null; }
}

/* ── Yahoo Finance (last resort) ──────────────────────────────── */
async function fetchYahoo(ticker, range, interval) {
  const enc = encodeURIComponent(ticker);
  const headers = { 'User-Agent': UA, 'Accept': 'application/json,*/*', 'Referer': 'https://finance.yahoo.com/' };
  for (const base of ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']) {
    try {
      const r = await fetch(`${base}/v8/finance/chart/${enc}?range=${range}&interval=${interval}`, { headers });
      if (r.ok) { const d = await r.json(); if (d?.chart?.result?.[0]) return d; }
    } catch {}
  }
  return null;
}

/* ── Handler ─────────────────────────────────────────────────── */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { ticker, range = '1d', key } = req.query;
  if (!ticker) return res.status(400).json({ error: 'ticker required' });

  const apiKey = key || process.env.PRICE_API_KEY || '';
  const intervalMap = { '5d': '15m', '1mo': '1d', '3mo': '1d', '1y': '1wk', 'max': '1mo' };
  const interval = intervalMap[range] || '1d';

  /* 1 — Twelve Data (reliable, works from any server) */
  if (apiKey) {
    const td = await fetchTwelveData(ticker, apiKey);
    if (td) {
      return res.json({
        chart: { result: [{ meta: { regularMarketPrice: td.price, currency: td.currency, symbol: ticker } }] },
      });
    }
  }

  /* 2 — Stooq (1d only, free, no auth) */
  if (range === '1d') {
    const stooq = await fetchStooq(ticker);
    if (stooq) {
      return res.json({
        chart: { result: [{ meta: { regularMarketPrice: stooq.price, currency: stooq.currency, symbol: ticker } }] },
      });
    }
  }

  /* 3 — Yahoo Finance */
  const yahoo = await fetchYahoo(ticker, range, interval);
  if (yahoo) {
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.json(yahoo);
  }

  return res.status(502).json({
    error: `Aucune donnée pour ${ticker}`,
    hint: apiKey ? 'Vérifiez votre clé API Twelve Data' : 'Ajoutez une clé API Twelve Data dans les Paramètres',
  });
}
