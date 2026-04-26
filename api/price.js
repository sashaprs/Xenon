const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

/* ── Stooq (primary — no auth required) ─────────────────────────── */
function toStooqTicker(ticker) {
  const t = ticker.toUpperCase();
  const map = { '^GSPC': '^spx', '^DJI': '^dji', '^IXIC': '^ndq', '^TNX': '10us.b', '^VIX': '^vix', '^RUT': '^rus' };
  if (map[t]) return map[t];
  if (t.startsWith('^')) return null;
  return t.toLowerCase() + '.us';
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
    if (lines.length < 2) return null;
    const last = lines[lines.length - 1].split(',');
    const close = parseFloat(last[4]);
    if (!close || isNaN(close)) return null;
    /* Stooq gives USD for US tickers; EUR suffix for European */
    const currency = st.endsWith('.de') || st.endsWith('.nl') || st.endsWith('.pa') ? 'EUR' : 'USD';
    return { price: close, currency };
  } catch { return null; }
}

/* ── Yahoo Finance (fallback) ────────────────────────────────────── */
async function fetchYahoo(ticker, range, interval) {
  const enc = encodeURIComponent(ticker);
  const headers = {
    'User-Agent': UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://finance.yahoo.com/',
    'Origin': 'https://finance.yahoo.com',
  };
  for (const base of ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']) {
    try {
      const r = await fetch(`${base}/v8/finance/chart/${enc}?range=${range}&interval=${interval}&includePrePost=false`, { headers });
      if (r.ok) {
        const data = await r.json();
        if (data?.chart?.result?.[0]) return data;
      }
    } catch {}
  }
  /* crumb fallback */
  try {
    const cr = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', { headers });
    if (cr.ok) {
      const crumb  = (await cr.text()).trim();
      const cookie = cr.headers.get('set-cookie')?.split(';')[0] || '';
      const r = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${enc}?range=${range}&interval=${interval}&crumb=${encodeURIComponent(crumb)}`,
        { headers: { ...headers, Cookie: cookie } }
      );
      if (r.ok) { const data = await r.json(); if (data?.chart?.result?.[0]) return data; }
    }
  } catch {}
  return null;
}

/* ── Handler ─────────────────────────────────────────────────────── */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { ticker, range = '1d' } = req.query;
  if (!ticker) return res.status(400).json({ error: 'ticker required' });

  const intervalMap = { '5d': '15m', '1mo': '1d', '3mo': '1d', '1y': '1wk', 'max': '1mo' };
  const interval = intervalMap[range] || '1d';

  /* For 1d range: try Stooq first (faster, no auth), then Yahoo */
  if (range === '1d') {
    const stooq = await fetchStooq(ticker);
    if (stooq) {
      /* Wrap in Yahoo-compatible shape so client code stays the same */
      return res.json({
        chart: {
          result: [{
            meta: { regularMarketPrice: stooq.price, currency: stooq.currency, symbol: ticker },
          }],
        },
      });
    }
  }

  /* Historical ranges: use Yahoo */
  const yahoo = await fetchYahoo(ticker, range, interval);
  if (yahoo) {
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.json(yahoo);
  }

  return res.status(502).json({ error: `No data available for ${ticker}` });
}
