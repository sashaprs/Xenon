const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function yahooFetch(ticker, range, interval) {
  const enc = encodeURIComponent(ticker);

  /* Try 1 — direct with browser-like headers */
  for (const base of ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']) {
    try {
      const r = await fetch(
        `${base}/v8/finance/chart/${enc}?range=${range}&interval=${interval}&includePrePost=false`,
        {
          headers: {
            'User-Agent': UA,
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br',
            'Referer': 'https://finance.yahoo.com/',
            'Origin': 'https://finance.yahoo.com',
          },
        }
      );
      if (r.ok) {
        const data = await r.json();
        if (data?.chart?.result?.[0]) return data;
      }
    } catch {}
  }

  /* Try 2 — crumb-based session */
  try {
    const crumbRes = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
      headers: { 'User-Agent': UA, 'Accept': '*/*' },
    });
    if (crumbRes.ok) {
      const crumb = (await crumbRes.text()).trim();
      const cookie = crumbRes.headers.get('set-cookie')?.split(';')[0] || '';
      const r = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${enc}?range=${range}&interval=${interval}&crumb=${encodeURIComponent(crumb)}`,
        { headers: { 'User-Agent': UA, 'Cookie': cookie, 'Accept': 'application/json' } }
      );
      if (r.ok) {
        const data = await r.json();
        if (data?.chart?.result?.[0]) return data;
      }
    }
  } catch {}

  return null;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { ticker, range = '1d' } = req.query;
  if (!ticker) return res.status(400).json({ error: 'ticker required' });

  const intervalMap = { '5d': '15m', '1mo': '1d', '3mo': '1d', '1y': '1wk', 'max': '1mo' };
  const interval = intervalMap[range] || '1d';

  const data = await yahooFetch(ticker, range, interval);
  if (!data) return res.status(502).json({ error: `No data for ${ticker}` });

  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  return res.json(data);
}
