const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

/* ── Cookie jar helpers ────────────────────────────────────────── */
function parseCookieHeaders(headers) {
  /* getSetCookie() is Node 18.14+; fall back to get() */
  const list = headers.getSetCookie ? headers.getSetCookie() : [headers.get('set-cookie')].filter(Boolean);
  const jar = {};
  list.forEach(raw => {
    const kv = raw.split(';')[0].trim();
    const eq = kv.indexOf('=');
    if (eq < 1) return;
    jar[kv.slice(0, eq).trim()] = kv.slice(eq + 1).trim();
  });
  return jar;
}
function jarToString(jar) { return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '); }
function mergeCookies(a, b) { return { ...a, ...b }; }

/* ── Yahoo session (cookie + crumb) ───────────────────────────── */
let _session = null;
let _sessionTs = 0;

async function getYahooSession() {
  if (_session && Date.now() - _sessionTs < 55 * 60_000) return _session; /* cache 55 min */

  let jar = {};

  /* Step 1 — get initial cookie from fc.yahoo.com (same as yfinance) */
  try {
    const r = await fetch('https://fc.yahoo.com', {
      headers: { 'User-Agent': UA, 'Accept': '*/*' },
      redirect: 'follow',
    });
    jar = mergeCookies(jar, parseCookieHeaders(r.headers));
  } catch { /* optional */ }

  /* Step 2 — also hit the main finance page to pick up consent cookies */
  try {
    const r = await fetch('https://finance.yahoo.com', {
      headers: { 'User-Agent': UA, 'Accept': 'text/html,*/*', 'Cookie': jarToString(jar) },
      redirect: 'follow',
    });
    jar = mergeCookies(jar, parseCookieHeaders(r.headers));
  } catch { /* optional */ }

  /* Step 3 — get crumb */
  for (const base of ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']) {
    try {
      const r = await fetch(`${base}/v1/test/getcrumb`, {
        headers: {
          'User-Agent': UA,
          'Accept': 'text/plain,*/*',
          'Referer': 'https://finance.yahoo.com/',
          'Cookie': jarToString(jar),
        },
      });
      jar = mergeCookies(jar, parseCookieHeaders(r.headers));
      if (!r.ok) continue;
      const crumb = (await r.text()).trim();
      /* crumb is a short alphanumeric/URL-encoded string, not HTML */
      if (!crumb || crumb.length > 100 || crumb.includes('<')) continue;
      _session = { crumb, cookie: jarToString(jar) };
      _sessionTs = Date.now();
      return _session;
    } catch { continue; }
  }
  return null;
}

/* ── Yahoo Finance v8 chart API ───────────────────────────────── */
async function fetchYahooChart(ticker, range, interval) {
  const enc = encodeURIComponent(ticker);
  const baseHeaders = {
    'User-Agent': UA,
    'Accept': 'application/json,*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://finance.yahoo.com/',
  };

  const urls = range => [
    `https://query1.finance.yahoo.com/v8/finance/chart/${enc}?range=${range}&interval=${interval}&includePrePost=false`,
    `https://query2.finance.yahoo.com/v8/finance/chart/${enc}?range=${range}&interval=${interval}&includePrePost=false`,
  ];

  /* A — no session (works from some IPs) */
  for (const url of urls(range)) {
    try {
      const r = await fetch(url, { headers: baseHeaders });
      if (r.ok) {
        const d = await r.json();
        if (d?.chart?.result?.[0]) return d;
      }
    } catch {}
  }

  /* B — with proper cookie + crumb session */
  try {
    const session = await getYahooSession();
    if (session) {
      for (const base of ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']) {
        const url = `${base}/v8/finance/chart/${enc}?range=${range}&interval=${interval}&crumb=${encodeURIComponent(session.crumb)}`;
        try {
          const r = await fetch(url, {
            headers: { ...baseHeaders, Cookie: session.cookie },
          });
          if (r.ok) {
            const d = await r.json();
            if (d?.chart?.result?.[0]) return d;
          }
        } catch {}
      }
    }
  } catch {}

  return null;
}

/* ── Yahoo Finance v7 quote (different endpoint, different block) */
async function fetchYahooQuote(ticker) {
  const enc = encodeURIComponent(ticker);
  const headers = {
    'User-Agent': UA,
    'Accept': 'application/json,*/*',
    'Referer': 'https://finance.yahoo.com/',
  };
  for (const base of ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']) {
    try {
      const r = await fetch(`${base}/v7/finance/quote?symbols=${enc}&fields=regularMarketPrice,currency,symbol`, { headers });
      if (!r.ok) continue;
      const d = await r.json();
      const q = d?.quoteResponse?.result?.[0];
      if (q?.regularMarketPrice) {
        return {
          chart: { result: [{ meta: { regularMarketPrice: q.regularMarketPrice, currency: q.currency || 'USD', symbol: ticker } }] },
        };
      }
    } catch {}
  }
  return null;
}

/* ── Stooq CSV (free, no auth) ─────────────────────────────────── */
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
    /* validate it's real CSV, not an anti-bot HTML page */
    if (lines.length < 2 || !lines[0].toLowerCase().startsWith('date')) return null;
    const last = lines[lines.length - 1].split(',');
    const close = parseFloat(last[4]);
    if (!close || isNaN(close)) return null;
    const currency = st.endsWith('.de') || st.endsWith('.nl') || st.endsWith('.pa') ? 'EUR' : 'USD';
    return { price: close, currency };
  } catch { return null; }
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

  if (range === '1d') {
    /* 1. Stooq — fastest, no auth */
    const stooq = await fetchStooq(ticker);
    if (stooq) {
      return res.json({
        chart: { result: [{ meta: { regularMarketPrice: stooq.price, currency: stooq.currency, symbol: ticker } }] },
      });
    }

    /* 2. Yahoo v7 quote — different endpoint from v8 */
    const yq = await fetchYahooQuote(ticker);
    if (yq) { res.setHeader('Cache-Control', 's-maxage=60'); return res.json(yq); }
  }

  /* 3. Yahoo v8 chart (with session fallback) — works for historical too */
  const yc = await fetchYahooChart(ticker, range, interval);
  if (yc) {
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.json(yc);
  }

  return res.status(502).json({ error: `No data for ${ticker}`, tried: ['stooq', 'yahoo-v7', 'yahoo-v8'] });
}
