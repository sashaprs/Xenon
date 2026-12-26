/* ─── Lieux des articles (accueil et pages article) ─────────────── */
/* Lieu choisi à la main pour un article (id → [lat, lon, nom]) */
const ARTICLE_PLACES = {
  10: [26.6, 56.3, "Détroit d'Ormuz"],
  9:  [48.86, 2.35, 'Paris'],
  8:  [29.4, 48, 'Golfe Persique'],
  7:  [51.5, -0.1, 'Londres'],
};
/* Sinon, premier mot reconnu dans le titre puis dans l'extrait */
const PLACE_WORDS = [
  [/ormuz|iran/i, [26.6, 56.3, "Détroit d'Ormuz"]],
  [/ta[iï]wan/i, [25, 121.5, 'Taïwan']],
  [/ukrain/i, [50.45, 30.5, 'Kyiv']],
  [/russ/i, [55.75, 37.6, 'Moscou']],
  [/isra[eë]l|gaza|palestin/i, [31.8, 35.2, 'Proche-Orient']],
  [/duba[iï]|[eé]mirats/i, [25.2, 55.3, 'Dubaï']],
  [/saoudi/i, [24.7, 46.7, 'Riyad']],
  [/chin(e|ois)/i, [39.9, 116.4, 'Pékin']],
  [/japon/i, [35.7, 139.7, 'Tokyo']],
  [/\binde\b|indien/i, [28.6, 77.2, 'New Delhi']],
  [/br[eé]sil/i, [-23.5, -46.6, 'São Paulo']],
  [/royaume-uni|britanni|londres/i, [51.5, -0.1, 'Londres']],
  [/allema/i, [52.5, 13.4, 'Berlin']],
  [/bce|europ[eé]/i, [50.85, 4.35, 'Bruxelles']],
  [/[eé]tats-unis|am[eé]ricain|\bfed\b|trump|wall street/i, [40.7, -74, 'New York']],
];
const PLACES_EN = {
  "Détroit d'Ormuz": 'Strait of Hormuz', 'Golfe Persique': 'Persian Gulf', 'Londres': 'London', 'Taïwan': 'Taiwan', 'Moscou': 'Moscow',
  'Proche-Orient': 'Middle East', 'Dubaï': 'Dubai', 'Riyad': 'Riyadh', 'Pékin': 'Beijing', 'Bruxelles': 'Brussels',
  'Kaboul': 'Kabul', 'Israël et Liban': 'Israel and Lebanon', 'Téhéran': 'Tehran', 'Union européenne': 'European Union',
  "Europe centrale et de l'Est": 'Central and Eastern Europe', 'Belgique': 'Belgium', 'Vienne': 'Vienna', 'Koweït': 'Kuwait', 'Bagdad': 'Baghdad',
  'Mossoul': 'Mosul', 'États-Unis': 'United States', 'Pennsylvanie': 'Pennsylvania', 'Facebook, Californie': 'Facebook, California',
};
const placeName = s => (EN && PLACES_EN[s]) || s;
function placeOf(a) {
  const [lat, lon, name] = findPlace(a);
  return [lat, lon, placeName(name)];
}
function findPlace(a) {
  if (ARTICLE_PLACES[a.id]) return ARTICLE_PLACES[a.id];
  for (const txt of [a.sourceTitle || a.title, a.sourceExcerpt || a.excerpt]) {
    const hit = PLACE_WORDS.find(([re]) => re.test(txt || ''));
    if (hit) return hit[1];
  }
  return [48.86, 2.35, 'Paris'];
}

/* Pays du portefeuille : [lat, lon, nom affiché] */
const COUNTRY_GEO = {
  'United States': [39, -98, 'États-Unis'], 'Netherlands': [52.2, 5.5, 'Pays-Bas'], 'France': [46.6, 2.4, 'France'],
  'Germany': [51, 10, 'Allemagne'], 'United Kingdom': [53, -1.5, 'Royaume-Uni'], 'Switzerland': [46.8, 8.2, 'Suisse'],
  'Italy': [42.8, 12.6, 'Italie'], 'Spain': [40.2, -3.6, 'Espagne'], 'Belgium': [50.7, 4.6, 'Belgique'],
  'Denmark': [56, 9.5, 'Danemark'], 'Sweden': [60, 15, 'Suède'], 'Norway': [61, 9, 'Norvège'], 'Ireland': [53.2, -8, 'Irlande'],
  'Canada': [52, -98, 'Canada'], 'Brazil': [-12, -51, 'Brésil'], 'Japan': [36, 138, 'Japon'], 'China': [34, 108, 'Chine'],
  'Hong Kong': [22.3, 114.2, 'Hong Kong'], 'Taiwan': [23.7, 121, 'Taïwan'], 'South Korea': [36.4, 127.9, 'Corée du Sud'],
  'India': [22, 79, 'Inde'], 'Australia': [-25, 134, 'Australie'], 'Singapore': [1.35, 103.8, 'Singapour'],
  'United Arab Emirates': [24.2, 54.5, 'Émirats arabes unis'], 'Saudi Arabia': [24, 45, 'Arabie saoudite'], 'Israel': [31.5, 34.9, 'Israël'],
};
