/* ─── Globe des pages article ──────────────────────────────────── */
/* Pour chaque article : [début du passage, lat, lon, nom, options].
   Le globe change de lieu quand le passage arrive à l'écran.
   zoom : distance de la caméra (plus petit = plus près) ; close : vue rapprochée d'Ormuz ; flow : trafic de 0 (bloqué) à 1. */
const EU = { zoom: 3.5 }, ME = { zoom: 3.7 };
const HORMUZ = [26.4, 56.1, "Détroit d'Ormuz"], NOTE = tr('Trafic schématique', 'Schematic traffic');
const ARTICLE_BEATS = {
  10: [
    ['Never interrupt your enemy when he\'s', ...HORMUZ, { close: 1, flow: 1, note: NOTE }],
    ['Quand "libérer un peuple"', ...HORMUZ, { close: 1, flow: 0.45, note: NOTE }],
    ["Ce n'est pas une nouveauté", 34.5, 69.2, 'Kaboul', ME],
    ['La racine du problème', 38.9, -77, 'Washington'],
    ["L'Iran, champion des échecs", ...HORMUZ, { close: 1, flow: 0, note: NOTE }],
    ['À qui profite le crime', 32.6, 35.3, 'Israël et Liban', ME],
    ['Le grand perdant, lui', 35.7, 51.4, 'Téhéran', ME],
    ['Et la Chine, dans tout ça', 39.9, 116.4, 'Pékin'],
  ],
  9: [
    ['Lors des élections européennes de 2014', 50.85, 4.35, 'Union européenne', EU],
    ['La Lituanie a ainsi fait', 54.7, 25.3, 'Vilnius', EU],
    ['Dans un 3e temps', 50, 22, 'Europe centrale et de l\'Est', EU],
    ['La mal inscription électorale', 48.86, 2.35, 'Paris', EU],
    ['Du point de vue rationnel', 50.85, 4.35, 'Belgique', EU],
    ['En Italie une liste', 41.9, 12.5, 'Rome', EU],
    ['Au micro de RTL', 48.86, 2.35, 'Paris', EU],
    ['Comme expliquer précédemment', 40.4, -3.7, 'Madrid', EU],
    ['Le cas de l’Autriche', 48.2, 16.4, 'Vienne', EU],
    ['En conclusion de cet article', 48.86, 2.35, 'Paris'],
  ],
  8: [
    ['Ce jour-là, en Afghanistan', 34.5, 69.2, 'Kaboul', ME],
    ['Août 1990', 29.4, 48, 'Koweït', ME],
    ['En dépit de la défaite', 33.3, 44.4, 'Bagdad', ME],
    ['Et enfin, 10 ans après', 40.7, -74, 'New York'],
    ['émerge en 2002 la notion', 38.9, -77, 'Washington'],
    ['Quelques semaines plus tard', 33.3, 44.4, 'Bagdad', ME],
    ['il proclamera le Califat à Mossoul', 36.3, 43.1, 'Mossoul', ME],
    ['Alors qu\'au début du millénaire', 48.86, 2.35, 'Paris', EU],
    ['On a pu voir qu', 29.4, 48, 'Golfe Persique', ME],
    ['L’attaque du Hamas contre Israël en est', 31.5, 34.9, 'Proche-Orient', ME],
  ],
  7: [
    ['Tout d’abord il faut savoir', 39, -98, 'États-Unis'],
    ['Mais en ce qui concerne les 4', 40.3, -76.9, 'Pennsylvanie'],
    ['une entreprise de technologie fondée à Londres', 51.5, -0.1, 'Londres', EU],
    ['Tout commence début 2014', 37.5, -122.2, 'Facebook, Californie'],
    ['La campagne de Donald Trump avait', 39, -98, 'États-Unis'],
    ['Lors d’un déplacement en Hongrie', 47.5, 19, 'Budapest', EU],
    ['Lors d’une conférence à Prague', 50.1, 14.4, 'Prague', EU],
    ['Lors de la campagne de 2016', 39, -98, 'États-Unis'],
    ['Cambridge Analytica nous a montré', 51.5, -0.1, 'Londres'],
  ],
};

function initArticleScene() {
  const a = window._article, doc = document.getElementById('doc');
  if (!a || !doc || window.xenonHero) return;
  const mark = (el, la, lo, name, o = {}) => {
    el.dataset.beat = '';
    el.dataset.geo = `${la},${lo}`;
    el.dataset.place = name;
    if (o.zoom) el.dataset.zoom = o.zoom;
    if (o.close) el.dataset.close = '';
    if (o.flow !== undefined) el.dataset.flow = o.flow;
    if (o.note) el.dataset.note = o.note;
  };
  mark(doc.querySelector('[data-doc-hero]'), ...placeOf(a));
  const blocks = [...doc.querySelectorAll('#docBody > p:not(.article-lead), #docBody > h2, #docBody > h3')];
  const beats = ARTICLE_BEATS[a.id] || [];
  const source = window._sourceBlocks?.length === blocks.length ? window._sourceBlocks : blocks.map(b => b.textContent);
  beats.forEach(([start, la, lo, name, o]) => {
    const el = blocks[source.findIndex(s => s.includes(start))];
    if (el) mark(el, la, lo, placeName(name), o);
  });
  /* Arrivée depuis l'accueil : la caméra part du sol et prend du recul */
  let arrive = false;
  try { arrive = sessionStorage.getItem('xenon-dive') === '1'; sessionStorage.removeItem('xenon-dive'); } catch (_) {}
  const api = window.XenonHero?.(document.getElementById('docScene'), {
    root: doc, doc: true, close: beats.some(b => b[4]?.close), label: document.getElementById('docPin'), manual: !!window.__still, arrive,
  });
  if (api) { doc.classList.add('is-3d'); window.xenonHero = api; }
}
document.addEventListener('article:ready', initArticleScene);
initArticleScene();
