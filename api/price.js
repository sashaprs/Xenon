export default async function handler(req, res) {
  const { ticker, range = '1d' } = req.query;
  if (!ticker) return res.status(400).json({ error: 'ticker required' });

  const intervalMap = { '5d': '15m', '1mo': '1d', '3mo': '1d', '1y': '1wk', 'max': '1mo' };
  const interval = intervalMap[range] || '1d';
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=${range}&interval=${interval}&includePrePost=false`;

  try {
    const r = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json,*/*;q=0.9',
        'Accept-Language': 'en-US,en;q=0.9',
      }
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.json(data);
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }
}
