/* ─── Nav ──────────────────────────────────────────────────────── */
const nav = document.getElementById('nav');
window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 20);
}, { passive: true });

const burger = document.getElementById('navBurger');
const mobileMenu = document.getElementById('mobileMenu');
burger?.addEventListener('click', () => mobileMenu.classList.toggle('open'));
mobileMenu?.querySelectorAll('.mobile-link').forEach(l => {
  l.addEventListener('click', () => mobileMenu.classList.remove('open'));
});

/* ─── Tabs ─────────────────────────────────────────────────────── */
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('tab-' + target)?.classList.add('active');
    if (target === 'allocation' && !window._allocDone) initAllocationCharts(window._portfolio);
  });
});

/* ─── Reveal ───────────────────────────────────────────────────── */
const revealObserver = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); revealObserver.unobserve(e.target); } });
}, { threshold: 0.08 });
function observe(el) { el.classList.add('reveal'); revealObserver.observe(el); }

/* ─── Chart defaults ───────────────────────────────────────────── */
Chart.defaults.color = 'rgba(240,240,240,0.35)';
Chart.defaults.borderColor = 'rgba(255,255,255,0.07)';
Chart.defaults.font.family = "'JetBrains Mono', monospace";
Chart.defaults.font.size = 10;

const PALETTE = ['#c8ff40','#4ade80','#60a5fa','rgba(240,240,240,0.2)','rgba(240,240,240,0.1)','#f59e0b','#f87171','#a78bfa','#fb923c'];
const TOOLTIP = { backgroundColor: '#111', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1, padding: 12 };

/* ─── Live price fetch ─────────────────────────────────────────── */
async function fetchLivePrice(ticker) {
  try {
    const r = await fetch(`/api/price?ticker=${encodeURIComponent(ticker)}&range=1d`);
    if (!r.ok) return null;
    const data = await r.json();
    const result = data.chart?.result?.[0];
    if (!result) return null;
    return {
      price: result.meta.regularMarketPrice,
      currency: result.meta.currency || 'USD',
    };
  } catch { return null; }
}

/* ─── Récit 3D : un lieu par article ───────────────────────────── */
const STORY_MAX = 4;
function renderStory(articles) {
  const box = document.getElementById('articles');
  if (!box) return;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); e.className = cls; if (txt) e.textContent = txt; return e; };
  box.replaceChildren(...articles.map(a => {
    const [lat, lon, name] = placeOf(a);
    const step = el('section', 'story-step');
    step.dataset.geo = `${lat},${lon}`;
    step.dataset.place = name;
    const inner = el('div', 'story-inner');
    const cta = el('div', 'hero-cta');
    const link = el('a', 'btn-primary', tr("Lire l'article", 'Read the article'));
    link.href = `${ARTICLE_PAGE}?id=${encodeURIComponent(a.id)}`;
    link.setAttribute('aria-label', `${tr("Lire l'article :", 'Read the article:')} ${a.title}`);
    cta.append(link);
    inner.append(el('p', 'story-kind', `${a.sector}, ${a.date}`), el('h2', 'story-title', a.title), el('p', 'story-text', a.excerpt), cta);
    step.append(inner);
    return step;
  }));
  window.xenonHero?.refresh();
}

/* ─── Portefeuille en relief ───────────────────────────────────── */
function renderTowers(holdings, breakdown = {}) {
  const num = s => { const v = parseFloat(String(s ?? '').replace('−', '-').replace(',', '.').replace(/[^0-9.\-]/g, '')); return Number.isFinite(v) ? v : null; };
  const lines = holdings.map(h => {
    const geo = COUNTRY_GEO[h.country];
    return { name: h.name, ticker: h.ticker, sector: word(h.sector || 'Autre'), country: h.country || 'Autre', countryName: EN ? h.country : geo?.[2] || h.country,
      geo: geo && [geo[0], geo[1]], weight: num(h.weight) || 0, pnl: num(h.pnlPct),
      parts: breakdown[h.ticker]?.segments.map(s => ({ name: tr(s.fr, s.en), value: s.value })),
      pnlText: num(h.pnlPct) === null ? '' : `${num(h.pnlPct) < 0 ? '−' : '+'}${Math.abs(num(h.pnlPct)).toLocaleString(LOCALE, { maximumFractionDigits: 0 })}${pc}` };
  });
  const held = lines.filter(l => l.weight > 0).sort((a, b) => b.weight - a.weight);
  if (held.length < 2) return;
  const fmt = (v, d = 0) => `${v.toLocaleString(LOCALE, { maximumFractionDigits: d })}${pc}`;
  const total = held.reduce((s, l) => s + l.weight, 0);
  const group = key => { const g = {}; held.forEach(l => { g[l[key]] = (g[l[key]] || 0) + l.weight; }); return Object.entries(g).sort((a, b) => b[1] - a[1]); };
  const sectors = group('sector'), countries = group('countryName');
  const top3 = held.slice(0, 3).reduce((s, l) => s + l.weight, 0) / total * 100;
  const missing = lines.filter(l => !l.weight).map(l => l.name);
  const fill = (id, title, text, cta, source) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    const el = (tag, cls, txt) => { const e = document.createElement(tag); e.className = cls; e.textContent = txt; return e; };
    const kids = [el('h2', 'story-title', title), el('p', 'story-text', text)];
    if (cta) { const w = el('div', 'hero-cta', ''), a = el('a', 'btn-primary', cta); a.href = '#portefeuille'; w.append(a); kids.push(w); }
    if (source) { const p = el('p', 'story-source', 'Source : '.replace(' :', tr('\u00a0:', ':'))), a = el('a', '', source.text); a.href = source.url; a.target = '_blank'; a.rel = 'noopener'; p.append(a); kids.push(p); }
    sec.firstElementChild.replaceChildren(...kids);
    sec.hidden = false;
  };
  fill('towerPositions', tr(`${held[0].name} pèse ${fmt(held[0].weight, 1)} du portefeuille`, `${held[0].name} makes up ${fmt(held[0].weight, 1)} of the portfolio`),
    tr(`La hauteur donne le poids, le vert la plus-value depuis l'achat. Les trois premières lignes font ${fmt(top3)} du total.${missing.length ? ` Sans cours enregistré : ${missing.join(', ')}.` : ''}`,
      `Height shows weight, green shows the gain since purchase. The top three positions make up ${fmt(top3)} of the total.${missing.length ? ` No recorded price: ${missing.join(', ')}.` : ''}`));
  fill('towerSectors', sectors.length > 1
    ? tr(`${sectors[0][0]} et ${sectors[1][0]}\u00a0: ${fmt((sectors[0][1] + sectors[1][1]) / total * 100)} du total`, `${sectors[0][0]} and ${sectors[1][0]}: ${fmt((sectors[0][1] + sectors[1][1]) / total * 100)} of the total`)
    : tr(`Tout en ${sectors[0][0]}`, `All in ${sectors[0][0]}`),
    tr('Les mêmes lignes, empilées par secteur.', 'The same positions, stacked by sector.'));
  fill('towerCountries', tr(`${countries[0][0]}\u00a0: ${fmt(countries[0][1] / total * 100)} du portefeuille`, `${countries[0][0]}: ${fmt(countries[0][1] / total * 100)} of the portfolio`),
    tr(`Chaque tour réunit les lignes d'un même pays.${held.some(l => /etf/i.test(l.sector + l.name)) ? ' Les ETF sont comptés dans leur pays de cotation.' : ''}`,
      `Each tower groups the positions held in one country.${held.some(l => /etf/i.test(l.sector + l.name)) ? ' ETFs are counted in their country of listing.' : ''}`), tr('Voir le détail', 'See the details'));
  held.filter(l => l.parts).slice(0, 3).forEach((l, i) => {
    const b = breakdown[l.ticker], t = EN ? b.en : b.fr;
    fill(`open${i + 1}`, t.title, t.text, null, { text: EN ? b.source.en : b.source.fr, url: b.source.url });
  });
  window._towers = lines;
  if (window.xenonHero) { window.xenonHero.setPortfolio(lines); window.xenonHero.refresh(); }
}

/* ─── Duel avec le S&P 500 (courbe 1 an) ───────────────────────── */
function renderDuel(perf) {
  const d = perf?.['1y'], sec = document.getElementById('duel');
  if (!sec || !d?.portfolio?.length || d.portfolio.length !== d.benchmark?.length) return;
  const gain = s => s.map(v => (v / s[0] - 1) * 100);
  const a = gain(d.portfolio), b = gain(d.benchmark), last = s => s[s.length - 1];
  const fmt = v => `${v < 0 ? '−' : '+'}${Math.abs(v).toLocaleString(LOCALE, { maximumFractionDigits: 1 })}${pc}`;
  const months = { Jan: ['janvier', 'January'], Fév: ['février', 'February'], Mar: ['mars', 'March'], Avr: ['avril', 'April'], Mai: ['mai', 'May'], Jui: ['juin', 'June'], Juil: ['juillet', 'July'], 'Aoû': ['août', 'August'], Sep: ['septembre', 'September'], Oct: ['octobre', 'October'], Nov: ['novembre', 'November'], 'Déc': ['décembre', 'December'] };
  const month = m => months[m]?.[EN ? 1 : 0] || dateText(m), from = month(d.labels[0]), to = month(last(d.labels));
  const de = /^[aeiouyàâéèêîôû]/i.test(from) ? `D'${from}` : `De ${from}`;
  const h = document.createElement('h2'), p = document.createElement('p');
  h.className = 'story-title'; p.className = 'story-text';
  h.textContent = tr(`En un an, ${fmt(last(a))} contre ${fmt(last(b))} pour le S&P\u00a0500`, `Over one year, ${fmt(last(a))} against ${fmt(last(b))} for the S&P\u00a0500`);
  p.textContent = tr(`${de} à ${to}, performance cumulée depuis le départ.`, `From ${from} to ${to}, cumulative return since the start.`);
  sec.firstElementChild.replaceChildren(h, p);
  sec.hidden = false;
  window._duel = { a, b, nameA: tr('Portefeuille', 'Portfolio'), nameB: 'S&P 500' };
  window.xenonHero?.setDuel(window._duel);
}

/* ─── Render articles ──────────────────────────────────────────── */
function renderArticles(articles) {
  const grid = document.getElementById('articlesGrid');
  if (!grid) return;
  grid.innerHTML = '';
  articles.forEach(a => {
    const card = document.createElement('article');
    card.className = 'article-card' + (a.featured ? ' article-featured' : '');
    const posX = a.imagePosX !== undefined ? a.imagePosX : 50;
    const posY = a.imagePosY !== undefined ? a.imagePosY : 50;
    card.innerHTML = `
      <div class="article-image${a.image ? '' : ' no-img'}${a.imageMode === 'portrait' ? ' img-portrait' : ''}">
        ${a.image ? `<img src="${a.image}" alt="${a.title}" style="object-position:${posX}% ${posY}%" />` : ''}
        <div class="article-image-overlay"></div>
        ${a.featured ? `<span class="article-featured-badge mono">${tr('À la une', 'Featured')}</span>` : ''}
      </div>
      <div class="article-content">
        <div class="article-meta">
          <span class="article-tag">${a.sector}</span>
          <span class="article-date mono">${a.date}</span>
        </div>
        <h3 class="article-title">${a.title}</h3>
        <p class="article-excerpt">${a.excerpt}</p>
        <a href="${ARTICLE_PAGE}?id=${a.id}" class="article-read mono">${tr('Lire', 'Read')} →</a>
      </div>`;
    grid.appendChild(card);
    observe(card);
  });
}

/* ─── Render KPIs ──────────────────────────────────────────────── */
function renderKPIs(kpis) {
  const grid = document.getElementById('kpisGrid');
  if (!grid) return;
  const items = [
    { label: tr('Rendement YTD', 'YTD return'), value: kpis.ytd, positive: kpis.ytdPositive },
    { label: tr('Rendement 1 an', '1-year return'), value: kpis.oneYear, positive: kpis.oneYearPositive },
    { label: tr('Drawdown max', 'Max drawdown'), value: kpis.maxDrawdown, positive: kpis.maxDrawdownPositive },
    { label: 'Sharpe ratio', value: kpis.sharpe, positive: kpis.sharpePositive },
    { label: tr('Volatilité ann.', 'Ann. volatility'), value: kpis.volatility, positive: kpis.volatilityPositive },
    { label: tr('Alpha vs S&P500', 'Alpha vs S&P 500'), value: kpis.alpha, positive: kpis.alphaPositive },
  ];
  grid.innerHTML = items.map(k => `
    <div class="kpi">
      <span class="kpi-label mono">${k.label}</span>
      <span class="kpi-value${k.positive === true ? ' positive' : k.positive === false ? ' negative' : ''}">${k.value}</span>
    </div>`).join('');
}

/* ─── Render Holdings ──────────────────────────────────────────── */
function fmtNum(n) { return n.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function renderHoldings(holdings) {
  const tbody = document.getElementById('holdingsBody');
  if (!tbody) return;
  tbody.innerHTML = holdings.map((h, i) => `
    <tr>
      <td><span class="asset-name">${h.name}</span><span class="asset-ticker mono">${h.ticker}</span></td>
      <td><span class="sector-badge">${word(h.sector)}</span></td>
      <td class="mono" id="live-weight-${i}">${h.weight || '—'}</td>
      <td class="mono">${priceText(h.entryPrice)}</td>
      <td class="mono" id="live-price-${i}">${priceText(h.currentPrice) || '—'}</td>
      <td class="mono ${h.positive ? 'positive' : 'negative'}" id="live-pnlpct-${i}">${h.pnlPct || '—'}</td>
    </tr>`).join('');

  /* live price updates per holding */
  holdings.forEach((h, i) => {
    if (!h.ticker) return;
    fetchLivePrice(h.ticker).then(result => {
      if (!result) return;
      const sym   = result.currency === 'EUR' ? '€' : '$';
      const price = result.price;
      const qty   = parseFloat(h.quantity) || 0;
      const priceCell = document.getElementById(`live-price-${i}`);
      if (priceCell) priceCell.textContent = `${sym}${fmtNum(price)}`;

      const entryNum = parseFloat((h.entryPrice || '').replace(/[^0-9.]/g, ''));
      if (!entryNum) return;
      const pct      = (price - entryNum) / entryNum * 100;
      const positive = pct >= 0;
      const pctStr   = `${positive ? '+' : ''}${pct.toFixed(1)}%`;

      const pnlPctCell = document.getElementById(`live-pnlpct-${i}`);
      if (pnlPctCell) { pnlPctCell.textContent = pctStr; pnlPctCell.className = `mono ${positive ? 'positive' : 'negative'}`; }
    });
  });

  /* top performers table */
  renderTopPerformers(holdings);
}

function renderTopPerformers(holdings) {
  const el = document.getElementById('topPerformersTable');
  if (!el) return;
  const withPnl = holdings
    .filter(h => h.pnlPct && h.pnlPct !== '—' && h.pnlPct !== '')
    .map(h => ({
      name: h.name,
      ticker: h.ticker,
      pnlPct: h.pnlPct,
      pnlAbs: h.pnl,
      positive: h.positive,
      pnlNum: parseFloat(h.pnlPct.replace(/[^0-9.\-]/g, '')) * (h.positive ? 1 : -1),
    }))
    .sort((a, b) => b.pnlNum - a.pnlNum);

  if (!withPnl.length) { el.innerHTML = ''; return; }

  const top = withPnl.slice(0, 3);
  const bot = withPnl.slice(-3).reverse();

  el.innerHTML = `
    <div class="performers-cols">
      <div class="performers-col">
        <div class="performers-col-title mono positive">▲ Top performers</div>
        ${top.map(h => `
          <div class="performer-row">
            <span class="performer-name">${h.name}</span>
            <span class="performer-ticker mono">${h.ticker}</span>
            <span class="performer-pct mono positive">${h.pnlPct}</span>
          </div>`).join('')}
      </div>
      <div class="performers-col">
        <div class="performers-col-title mono negative">▼ ${tr('Moins performants', 'Weakest performers')}</div>
        ${bot.map(h => `
          <div class="performer-row">
            <span class="performer-name">${h.name}</span>
            <span class="performer-ticker mono">${h.ticker}</span>
            <span class="performer-pct mono ${h.positive ? 'positive' : 'negative'}">${h.pnlPct}</span>
          </div>`).join('')}
      </div>
    </div>`;
}

/* ─── Performance charts ───────────────────────────────────────── */
let perfChart = null;

function initPerformanceCharts(p) {
  const ctxPerf = document.getElementById('chartPerformance');
  if (ctxPerf) {
    const perfData = p.performance?.['1y'] || p.performance;

    perfChart = new Chart(ctxPerf, {
      type: 'line',
      data: {
        labels: perfData.labels.map(dateText),
        datasets: [
          { label: tr('Portefeuille', 'Portfolio'), data: perfData.portfolio, borderColor: '#c8ff40', backgroundColor: 'rgba(200,255,64,0.05)', borderWidth: 1.5, fill: true, tension: 0.3, pointRadius: 0, pointHoverRadius: 4 },
          { label: 'S&P 500', data: perfData.benchmark, borderColor: 'rgba(240,240,240,0.2)', backgroundColor: 'transparent', borderWidth: 1, fill: false, tension: 0.3, pointRadius: 0, borderDash: [4, 4] },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 12, padding: 16, usePointStyle: true } }, tooltip: { ...TOOLTIP, callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(1)}` } } },
        scales: { x: { grid: { color: 'rgba(255,255,255,0.05)' } }, y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { callback: v => v.toFixed(0) } } },
      },
    });

    document.querySelectorAll('.period-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const period = btn.dataset.period;
        const data = window._portfolio?.performance?.[period];
        if (data && perfChart) {
          perfChart.data.labels = data.labels.map(dateText);
          perfChart.data.datasets[0].data = data.portfolio;
          perfChart.data.datasets[1].data = data.benchmark;
          perfChart.update('active');
        }
      });
    });
  }

  const ctxM = document.getElementById('chartMonthly');
  if (ctxM && p.monthlyReturns?.labels?.length) {
    const vals = p.monthlyReturns.values;
    new Chart(ctxM, {
      type: 'line',
      data: {
        labels: p.monthlyReturns.labels.map(dateText),
        datasets: [{
          label: tr('Rendement %', 'Return %'),
          data: vals,
          borderColor: '#c8ff40',
          backgroundColor: 'rgba(200,255,64,0.06)',
          borderWidth: 1.5,
          fill: true,
          tension: 0.35,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: vals.map(v => v >= 0 ? '#4ade80' : '#f87171'),
          pointBorderColor: 'transparent',
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { ...TOOLTIP, callbacks: { label: ctx => ` ${ctx.parsed.y > 0 ? '+' : ''}${ctx.parsed.y.toFixed(1)}%` } } },
        scales: {
          x: { grid: { display: false } },
          y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { callback: v => `${v}%` } },
        },
      },
    });
  }
}

/* ─── Compute allocations from holdings ────────────────────────── */
function computeAllocations(holdings) {
  let total = 0;
  const bySector = {}, byCountry = {}, byMarketCap = {};

  holdings.forEach(h => {
    const qty   = parseFloat(h.quantity) || 0;
    const price = parseFloat((h.currentPrice || '').replace(/[^0-9.]/g, '')) || 0;
    if (qty <= 0 || price <= 0) return;
    const val = qty * price;
    total += val;

    const sector = h.sector || 'Autre';
    bySector[sector] = (bySector[sector] || 0) + val;

    const country = h.country || 'Autre';
    byCountry[country] = (byCountry[country] || 0) + val;

    const cap = h.marketCapCategory || 'Autre';
    byMarketCap[cap] = (byMarketCap[cap] || 0) + val;
  });

  if (total <= 0) return null;

  const toArr = obj => Object.entries(obj)
    .map(([label, v]) => ({ label, value: Math.round(v / total * 100) }))
    .sort((a, b) => b.value - a.value);

  return {
    byAsset:    toArr(bySector),
    byGeo:      toArr(byCountry),
    byMarketCap: toArr(byMarketCap),
  };
}

/* ─── Allocation charts (lazy) ─────────────────────────────────── */
function initAllocationCharts(p) {
  window._allocDone = true;

  /* prefer computed from live holdings, fall back to stored */
  const computed = computeAllocations(p.holdings || []);
  const byAsset    = computed?.byAsset    || p.allocationByAsset || [];
  const byGeo      = computed?.byGeo      || p.allocationByGeo   || [];
  const byMarketCap = computed?.byMarketCap || p.marketCapBreakdown || [];

  const makeDoughnut = (id, labels, values) => {
    const ctx = document.getElementById(id);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'doughnut',
      data: { labels, datasets: [{ data: values, backgroundColor: PALETTE, borderColor: 'rgba(0,0,0,0)', borderWidth: 2, hoverOffset: 6 }] },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '65%',
        plugins: { legend: { position: 'right', labels: { boxWidth: 10, padding: 14, usePointStyle: true } }, tooltip: { ...TOOLTIP, callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed}%` } } },
      },
    });
  };

  makeDoughnut('chartAllocation', byAsset.map(a => word(a.label)), byAsset.map(a => a.value));
  makeDoughnut('chartGeo', byGeo.map(a => word(a.label)), byGeo.map(a => a.value));
  makeDoughnut('chartMarketCap', byMarketCap.map(a => word(a.label)), byMarketCap.map(a => a.value));

  /* key ratios */
  renderKeyRatios(p.holdings || []);
}

function renderKeyRatios(holdings) {
  const el = document.getElementById('keyRatiosTable');
  if (!el) return;

  let totalVal = 0, wPE = 0, wDY = 0, peCnt = 0, dyCnt = 0;
  holdings.forEach(h => {
    const qty   = parseFloat(h.quantity) || 0;
    const price = parseFloat((h.currentPrice || '').replace(/[^0-9.]/g, '')) || 0;
    if (qty <= 0 || price <= 0) return;
    const val = qty * price;
    totalVal += val;
    if (h.pe) { wPE += h.pe * val; peCnt += val; }
    if (h.dividendYield) { wDY += h.dividendYield * val; dyCnt += val; }
  });

  const avgPE = peCnt > 0 ? (wPE / peCnt).toFixed(1) : '—';
  const avgDY = dyCnt > 0 ? (wDY / dyCnt).toFixed(2) + '%' : '—';

  el.innerHTML = `
    <div class="key-ratio-row">
      <span class="kr-label mono">${tr('P/E pondéré', 'Weighted P/E')}</span>
      <span class="kr-value">${avgPE}</span>
    </div>
    <div class="key-ratio-row">
      <span class="kr-label mono">${tr('Div. yield moy.', 'Avg. div. yield')}</span>
      <span class="kr-value">${avgDY}</span>
    </div>
    <div class="key-ratio-row">
      <span class="kr-label mono">${tr('Nb positions', 'Positions')}</span>
      <span class="kr-value">${holdings.filter(h => parseFloat(h.quantity) > 0).length}</span>
    </div>`;
}

/* ─── Render Reporting ─────────────────────────────────────────── */
function renderReporting(reports) {
  const grid = document.getElementById('reportsGrid');
  if (!grid) return;
  if (!reports || !reports.length) {
    grid.innerHTML = `<p class="mono" style="color:var(--muted);padding:20px 0">${tr('Aucun rapport disponible.', 'No reports available yet.')}</p>`;
    return;
  }
  const sorted = [...reports].sort((a, b) => (b.id || 0) - (a.id || 0));
  grid.innerHTML = sorted.map(r => `
    <div class="report-card">
      <div class="report-card-header">
        <span class="report-period mono">${r.period || ''}</span>
        ${r.perf ? `<span class="report-perf mono ${r.perfPositive ? 'positive' : 'negative'}">${r.perf}</span>` : ''}
      </div>
      <h3 class="report-title">${r.title || ''}</h3>
      ${r.summary ? `<p class="report-summary mono">${r.summary}</p>` : ''}
      ${r.commentary ? `<p class="report-commentary">${r.commentary}</p>` : ''}
      ${r.highlights?.length ? `<ul class="report-highlights">${r.highlights.map(h => `<li>${h}</li>`).join('')}</ul>` : ''}
      ${r.fileUrl ? `<a href="${r.fileUrl}" download="${r.fileName || 'rapport'}" class="report-download mono">↓ ${tr('Télécharger le rapport', 'Download the report')}</a>` : ''}
    </div>`).join('');
}

/* ─── Render About ─────────────────────────────────────────────── */
function renderAbout(about) {
  const layout = document.querySelector('.about-layout');
  const wrap = document.getElementById('aboutPhotoWrap');
  if (!wrap || !layout) return;

  layout.classList.toggle('about-layout--landscape', about.mode === 'landscape');

  const posX = about.posX !== undefined ? about.posX : 50;
  const posY = about.posY !== undefined ? about.posY : 20;
  if (about.photo) {
    wrap.innerHTML = `<img src="${about.photo}" alt="${about.name || ''}" style="object-position:${posX}% ${posY}%" />`;
  } else {
    wrap.innerHTML = `<div class="about-photo-empty mono">${tr('Photo à venir', 'Photo coming soon')}</div>`;
  }

  const nameEl = document.getElementById('aboutName');
  const roleEl = document.getElementById('aboutRole');
  const textEl = document.getElementById('aboutText');
  if (nameEl) nameEl.textContent = about.name || '';
  if (roleEl) roleEl.textContent = about.role || '';
  if (textEl) textEl.textContent = about.text || '';
  const linkedinEl = document.getElementById('aboutLinkedin');
  if (linkedinEl) {
    if (about.linkedin) {
      const url = about.linkedin.startsWith('http') ? about.linkedin : 'https://' + about.linkedin;
      linkedinEl.href = url;
      linkedinEl.style.display = 'inline-flex';
    } else {
      linkedinEl.style.display = 'none';
    }
  }
}

/* ─── Bootstrap ────────────────────────────────────────────────── */
async function init() {
  try {
    const [rawArticles, portfolio, rawAbout, t, breakdown] = await Promise.all([
      fetch('data/articles.json').then(r => r.json()),
      fetch('data/portfolio.json').then(r => r.json()),
      fetch('data/about.json').then(r => r.json()).catch(() => ({})),
      loadTranslations(),
      fetch('data/breakdown.json').then(r => r.json()).catch(() => ({})),
    ]);
    const articles = rawArticles.map(a => localizeArticle(a, t));
    const about = { ...rawAbout, ...(t?.about || {}) };
    window._portfolio = portfolio;
    renderStory(articles.slice(0, STORY_MAX));
    if (articles.length > STORY_MAX) {
      document.getElementById('moreArticles').hidden = false;
      renderArticles(articles.slice(STORY_MAX));
    }
    renderKPIs(portfolio.kpis);
    renderHoldings(portfolio.holdings);
    renderDuel(portfolio.performance);
    renderTowers(portfolio.holdings, breakdown);
    initPerformanceCharts(portfolio);
    renderReporting(portfolio.reports || []);
    renderAbout(about);
    document.querySelectorAll('.section-header, .chart-card').forEach(observe);
    /* le récit vient de changer la hauteur de page : on se recale sur l'ancre */
    const anchor = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (anchor) {
      const align = () => anchor.scrollIntoView({ behavior: 'instant' });
      align();
      if (document.readyState !== 'complete') window.addEventListener('load', () => requestAnimationFrame(align), { once: true });
    }
  } catch (e) {
    console.error('Data load failed', e);
    const g = document.getElementById('articlesGrid');
    document.getElementById('moreArticles')?.removeAttribute('hidden');
    if (g) g.innerHTML = `<p class="mono" style="color:var(--muted);padding:20px">${tr('Erreur de chargement.', 'Could not load the content.')}</p>`;
  }
}

init();
