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

const PALETTE = ['#c8ff40','#4ade80','#60a5fa','rgba(240,240,240,0.2)','rgba(240,240,240,0.1)','#f59e0b'];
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
      </div>
      <div class="article-content">
        <div class="article-meta">
          <span class="article-tag">${a.sector}</span>
          <span class="article-date mono">${a.date}</span>
        </div>
        <h3 class="article-title">${a.title}</h3>
        <p class="article-excerpt">${a.excerpt}</p>
        <a href="article.html?id=${a.id}" class="article-read mono">${a.featured ? "Lire l'article →" : 'Lire →'}</a>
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
    { label: 'Rendement YTD', value: kpis.ytd, positive: kpis.ytdPositive },
    { label: 'Rendement 1 an', value: kpis.oneYear, positive: kpis.oneYearPositive },
    { label: 'Drawdown max', value: kpis.maxDrawdown, positive: kpis.maxDrawdownPositive },
    { label: 'Sharpe ratio', value: kpis.sharpe, positive: kpis.sharpePositive },
    { label: 'Volatilité ann.', value: kpis.volatility, positive: kpis.volatilityPositive },
    { label: 'Alpha vs S&P500', value: kpis.alpha, positive: kpis.alphaPositive },
  ];
  grid.innerHTML = items.map(k => `
    <div class="kpi">
      <span class="kpi-label mono">${k.label}</span>
      <span class="kpi-value${k.positive === true ? ' positive' : k.positive === false ? ' negative' : ''}">${k.value}</span>
    </div>`).join('');
}

/* ─── Render Holdings ──────────────────────────────────────────── */
function fmtNum(n) { return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function renderHoldings(holdings) {
  const tbody = document.getElementById('holdingsBody');
  if (!tbody) return;
  tbody.innerHTML = holdings.map((h, i) => `
    <tr>
      <td><span class="asset-name">${h.name}</span><span class="asset-ticker mono">${h.ticker}</span></td>
      <td><span class="sector-badge">${h.sector}</span></td>
      <td class="mono" id="live-weight-${i}">${h.weight}</td>
      <td class="mono">${h.entryPrice}</td>
      <td class="mono" id="live-price-${i}">${h.currentPrice}</td>
      <td class="mono ${h.positive ? 'positive' : 'negative'}" id="live-pnl-${i}">${h.pnl}</td>
      <td class="mono ${h.positive ? 'positive' : 'negative'}" id="live-pnlpct-${i}">${h.pnlPct}</td>
    </tr>`).join('');

  /* show portfolio total bar if data available */
  const kpis = window._portfolio?.kpis;
  const bar = document.getElementById('portfolioTotalBar');
  if (bar && kpis?.totalValue) {
    bar.style.display = 'flex';
    const tv = document.getElementById('ptbTotalValue');
    const tp = document.getElementById('ptbTotalPnl');
    if (tv) tv.textContent = kpis.totalValue;
    if (tp) {
      tp.textContent = kpis.totalPnl || '—';
      tp.className = `ptb-value ${kpis.totalPnlPositive ? 'positive' : 'negative'}`;
    }
  }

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
      const pnlAbs   = (price - entryNum) * qty;
      const pnlStr   = qty ? `${positive ? '+' : ''}${sym}${fmtNum(Math.abs(pnlAbs))}` : `${positive ? '+' : ''}${sym}${fmtNum(Math.abs(price - entryNum))}`;

      const pnlCell    = document.getElementById(`live-pnl-${i}`);
      const pnlPctCell = document.getElementById(`live-pnlpct-${i}`);
      if (pnlCell)    { pnlCell.textContent    = pnlStr; pnlCell.className    = `mono ${positive ? 'positive' : 'negative'}`; }
      if (pnlPctCell) { pnlPctCell.textContent = pctStr; pnlPctCell.className = `mono ${positive ? 'positive' : 'negative'}`; }
    });
  });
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
        labels: perfData.labels,
        datasets: [
          { label: 'Portefeuille', data: perfData.portfolio, borderColor: '#c8ff40', backgroundColor: 'rgba(200,255,64,0.05)', borderWidth: 1.5, fill: true, tension: 0.3, pointRadius: 0, pointHoverRadius: 4 },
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

    /* period toggle */
    document.querySelectorAll('.period-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const period = btn.dataset.period;
        const data = window._portfolio?.performance?.[period];
        if (data && perfChart) {
          perfChart.data.labels = data.labels;
          perfChart.data.datasets[0].data = data.portfolio;
          perfChart.data.datasets[1].data = data.benchmark;
          perfChart.update('active');
        }
      });
    });
  }

  const ctxM = document.getElementById('chartMonthly');
  if (ctxM) {
    new Chart(ctxM, {
      type: 'bar',
      data: {
        labels: p.monthlyReturns.labels,
        datasets: [{ label: 'Rendement %', data: p.monthlyReturns.values, backgroundColor: p.monthlyReturns.values.map(v => v >= 0 ? 'rgba(74,222,128,0.7)' : 'rgba(248,113,113,0.7)'), borderColor: p.monthlyReturns.values.map(v => v >= 0 ? '#4ade80' : '#f87171'), borderWidth: 1, borderRadius: 2 }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { ...TOOLTIP, callbacks: { label: ctx => ` ${ctx.parsed.y > 0 ? '+' : ''}${ctx.parsed.y.toFixed(1)}%` } } },
        scales: { x: { grid: { display: false } }, y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { callback: v => `${v}%` } } },
      },
    });
  }
}

/* ─── Allocation charts (lazy) ─────────────────────────────────── */
function initAllocationCharts(p) {
  window._allocDone = true;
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
  makeDoughnut('chartAllocation', p.allocationByAsset.map(a => a.label), p.allocationByAsset.map(a => a.value));
  makeDoughnut('chartGeo', p.allocationByGeo.map(a => a.label), p.allocationByGeo.map(a => a.value));

  const ctxH = document.getElementById('chartAllocationHistory');
  if (ctxH) {
    new Chart(ctxH, {
      type: 'bar',
      data: {
        labels: p.allocationHistory.labels,
        datasets: p.allocationHistory.datasets.map((d, i) => ({ label: d.label, data: d.data, backgroundColor: PALETTE[i], borderRadius: 2 })),
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top', align: 'end', labels: { boxWidth: 10, padding: 14, usePointStyle: true } }, tooltip: TOOLTIP },
        scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { callback: v => `${v}%` } } },
      },
    });
  }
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
    wrap.innerHTML = `<div class="about-photo-empty mono">Photo à venir</div>`;
  }

  const nameEl = document.getElementById('aboutName');
  const roleEl = document.getElementById('aboutRole');
  const textEl = document.getElementById('aboutText');
  if (nameEl) nameEl.textContent = about.name || '';
  if (roleEl) roleEl.textContent = about.role || '';
  if (textEl) textEl.textContent = about.text || '';
}

/* ─── Bootstrap ────────────────────────────────────────────────── */
async function init() {
  try {
    const [articles, portfolio, about] = await Promise.all([
      fetch('data/articles.json').then(r => r.json()),
      fetch('data/portfolio.json').then(r => r.json()),
      fetch('data/about.json').then(r => r.json()).catch(() => ({})),
    ]);
    window._portfolio = portfolio;
    renderArticles(articles);
    renderKPIs(portfolio.kpis);
    renderHoldings(portfolio.holdings);
    initPerformanceCharts(portfolio);
    renderAbout(about);
    document.querySelectorAll('.section-header, .chart-card').forEach(observe);
  } catch (e) {
    console.error('Data load failed', e);
    const g = document.getElementById('articlesGrid');
    if (g) g.innerHTML = '<p class="mono" style="color:var(--muted);padding:20px">Erreur de chargement.</p>';
  }
}

init();
