const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const SECTOR_MAP = {
  'Technology': 'Tech', 'Financial Services': 'Finance', 'Healthcare': 'Santé',
  'Energy': 'Énergie', 'Consumer Cyclical': 'Consommation', 'Consumer Defensive': 'Consommation',
  'Industrials': 'Industrie', 'Basic Materials': 'Matériaux',
  'Communication Services': 'Télécom', 'Real Estate': 'Immobilier', 'Utilities': 'Services',
};

function mapSector(s) { return SECTOR_MAP[s] || s || null; }

function capCategory(cap) {
  if (!cap) return null;
  if (cap >= 200e9) return 'Mega Cap';
  if (cap >= 10e9)  return 'Large Cap';
  if (cap >= 2e9)   return 'Mid Cap';
  return 'Small Cap';
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { ticker } = req.query;
  if (!ticker) return res.status(400).json({ error: 'ticker required' });

  const enc = encodeURIComponent(ticker);
  const modules = 'price,summaryProfile,summaryDetail';
  const headers = {
    'User-Agent': UA,
    'Accept': 'application/json',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://finance.yahoo.com/',
    'Origin': 'https://finance.yahoo.com',
  };

  for (const base of ['https://query2.finance.yahoo.com', 'https://query1.finance.yahoo.com']) {
    try {
      const r = await fetch(`${base}/v10/finance/quoteSummary/${enc}?modules=${modules}`, { headers });
      if (!r.ok) continue;
      const data = await r.json();
      const result = data?.quoteSummary?.result?.[0];
      if (!result) continue;

      const price   = result.price || {};
      const profile = result.summaryProfile || {};
      const detail  = result.summaryDetail || {};
      const cap     = price.marketCap?.raw || null;

      return res.json({
        name:               price.longName || price.shortName || ticker,
        country:            profile.country || null,
        sector:             mapSector(profile.sector),
        industry:           profile.industry || null,
        currency:           price.currency || 'USD',
        marketCap:          cap,
        marketCapCategory:  capCategory(cap),
        pe:                 detail.trailingPE?.raw || null,
        dividendYield:      detail.dividendYield?.raw ? +(detail.dividendYield.raw * 100).toFixed(2) : null,
        currentPrice:       price.regularMarketPrice?.raw || null,
      });
    } catch {}
  }

  return res.status(502).json({ error: `No data for ${ticker}` });
}
