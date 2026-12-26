/* ─── Langue de la page (<html lang>) ──────────────────────────── */
const EN = document.documentElement.lang === 'en';
const LOCALE = EN ? 'en-GB' : 'fr-FR';
const tr = (fr, en) => (EN ? en : fr);
const pc = EN ? '%' : '\u00a0%';
const ARTICLE_PAGE = EN ? 'article-en.html' : 'article.html';
const HOME_PAGE = EN ? 'en.html' : 'index.html';

/* Mots courts des données (rubriques, secteurs, mois) */
const WORDS_EN = { 'Géopolitique': 'Geopolitics', 'Politique': 'Politics', 'Économie': 'Economics', 'IA / AI': 'AI', 'Autre': 'Other' };
const MONTHS_EN = { Fév: 'Feb', Avr: 'Apr', Mai: 'May', Juin: 'Jun', Jui: 'Jun', Juil: 'Jul', 'Aoû': 'Aug', 'Août': 'Aug', 'Déc': 'Dec' };
const word = s => (EN && WORDS_EN[s]) || s;
const dateText = s => (EN ? String(s ?? '').replace(/\p{L}+/gu, m => MONTHS_EN[m] || m) : s);
/* « $1 427,02 » → « $1,427.02 » */
const priceText = s => (EN && s ? String(s).replace(/[\s\u00a0\u202f](?=\d{3})/g, '\u0001').replace(/,(?=\d{1,2}$)/, '.').replace(/\u0001/g, ',') : s);

/* Traductions : data/en.json. Un article sans traduction reste en français, signalé comme tel. */
async function loadTranslations() {
  if (!EN) return null;
  return fetch('data/en.json').then(r => r.json()).catch(() => ({}));
}
function localizeArticle(a, t) {
  if (!EN) return a;
  const e = t?.articles?.[a.id];
  return { ...a, ...(e || {}), sourceContent: a.content, sourceTitle: a.title, sourceExcerpt: a.excerpt, untranslated: !e,
    sector: word(a.sector), date: dateText(a.date) + (e ? '' : ' (in French)') };
}
