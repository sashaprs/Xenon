/* ─── Nav scroll effect ────────────────────────────────────────── */
const nav = document.getElementById('nav');
window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 20);
}, { passive: true });

/* ─── Mobile menu ──────────────────────────────────────────────── */
const burger = document.getElementById('navBurger');
const mobileMenu = document.getElementById('mobileMenu');
burger?.addEventListener('click', () => {
  mobileMenu.classList.toggle('open');
});
mobileMenu?.querySelectorAll('.mobile-link').forEach(link => {
  link.addEventListener('click', () => mobileMenu.classList.remove('open'));
});

/* ─── Tabs ─────────────────────────────────────────────────────── */
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('tab-' + target)?.classList.add('active');
    if (target === 'allocation' && !window._allocChartsDone) initAllocationCharts();
  });
});

/* ─── Reveal on scroll ─────────────────────────────────────────── */
const observer = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.classList.add('visible');
      observer.unobserve(e.target);
    }
  });
}, { threshold: 0.08 });

document.querySelectorAll('.article-card, .kpi, .chart-card, .section-header').forEach(el => {
  el.classList.add('reveal');
  observer.observe(el);
});

/* ─── Chart defaults ───────────────────────────────────────────── */
Chart.defaults.color = 'rgba(240,240,240,0.35)';
Chart.defaults.borderColor = 'rgba(255,255,255,0.07)';
Chart.defaults.font.family = "'JetBrains Mono', monospace";
Chart.defaults.font.size = 10;

/* ─── Performance chart ─────────────────────────────────────────── */
const months = ['Avr', 'Mai', 'Jui', 'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc', 'Jan', 'Fév', 'Mar'];
const portfolioValues = [100, 103.2, 108.4, 106.1, 111.8, 115.3, 112.9, 118.6, 122.4, 127.1, 131.8, 134.2];
const benchmarkValues = [100, 101.8, 104.2, 102.6, 107.1, 109.4, 107.8, 111.2, 113.8, 116.4, 118.2, 120.6];

const ctxPerf = document.getElementById('chartPerformance');
if (ctxPerf) {
  new Chart(ctxPerf, {
    type: 'line',
    data: {
      labels: months,
      datasets: [
        {
          label: 'Portefeuille',
          data: portfolioValues,
          borderColor: '#c8ff40',
          backgroundColor: 'rgba(200,255,64,0.05)',
          borderWidth: 1.5,
          fill: true,
          tension: 0.3,
          pointRadius: 0,
          pointHoverRadius: 4,
        },
        {
          label: 'S&P 500',
          data: benchmarkValues,
          borderColor: 'rgba(240,240,240,0.2)',
          backgroundColor: 'transparent',
          borderWidth: 1,
          fill: false,
          tension: 0.3,
          pointRadius: 0,
          borderDash: [4, 4],
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { boxWidth: 12, padding: 16, usePointStyle: true, pointStyleWidth: 10 },
        },
        tooltip: {
          backgroundColor: '#111',
          borderColor: 'rgba(255,255,255,0.1)',
          borderWidth: 1,
          padding: 12,
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(1)}`,
          },
        },
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { padding: 8 } },
        y: {
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { padding: 8, callback: v => v.toFixed(0) },
        },
      },
    },
  });
}

/* ─── Monthly returns bar chart ────────────────────────────────── */
const monthlyReturns = [3.2, 5.0, -2.1, 5.4, 3.1, -2.1, 5.0, 3.2, 3.8, 3.7, 1.8];
const ctxMonthly = document.getElementById('chartMonthly');
if (ctxMonthly) {
  new Chart(ctxMonthly, {
    type: 'bar',
    data: {
      labels: months.slice(0, 11),
      datasets: [{
        label: 'Rendement %',
        data: monthlyReturns,
        backgroundColor: monthlyReturns.map(v => v >= 0 ? 'rgba(74,222,128,0.7)' : 'rgba(248,113,113,0.7)'),
        borderColor: monthlyReturns.map(v => v >= 0 ? '#4ade80' : '#f87171'),
        borderWidth: 1,
        borderRadius: 2,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#111',
          borderColor: 'rgba(255,255,255,0.1)',
          borderWidth: 1,
          padding: 12,
          callbacks: { label: ctx => ` ${ctx.parsed.y > 0 ? '+' : ''}${ctx.parsed.y.toFixed(1)}%` },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { padding: 6 } },
        y: {
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { padding: 8, callback: v => `${v}%` },
        },
      },
    },
  });
}

/* ─── Allocation charts (lazy — only on tab click) ──────────────── */
function initAllocationCharts() {
  window._allocChartsDone = true;

  const ctxAlloc = document.getElementById('chartAllocation');
  if (ctxAlloc) {
    new Chart(ctxAlloc, {
      type: 'doughnut',
      data: {
        labels: ['Actions Tech', 'Actions Finance', 'Émergents', 'Obligations', 'Liquidités', 'Commodités'],
        datasets: [{
          data: [38, 18, 14, 16, 8, 6],
          backgroundColor: ['#c8ff40','#4ade80','#60a5fa','rgba(240,240,240,0.15)','rgba(240,240,240,0.08)','#f59e0b'],
          borderColor: 'rgba(0,0,0,0)',
          borderWidth: 2,
          hoverOffset: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: {
            position: 'right',
            labels: { boxWidth: 10, padding: 14, usePointStyle: true },
          },
          tooltip: {
            backgroundColor: '#111',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            padding: 12,
            callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed}%` },
          },
        },
      },
    });
  }

  const ctxGeo = document.getElementById('chartGeo');
  if (ctxGeo) {
    new Chart(ctxGeo, {
      type: 'doughnut',
      data: {
        labels: ['Amérique du Nord', 'Europe', 'Asie-Pacifique', 'Marchés émergents', 'Autres'],
        datasets: [{
          data: [52, 22, 14, 8, 4],
          backgroundColor: ['#c8ff40','#60a5fa','#f59e0b','#4ade80','rgba(240,240,240,0.12)'],
          borderColor: 'rgba(0,0,0,0)',
          borderWidth: 2,
          hoverOffset: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: {
            position: 'right',
            labels: { boxWidth: 10, padding: 14, usePointStyle: true },
          },
          tooltip: {
            backgroundColor: '#111',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            padding: 12,
            callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed}%` },
          },
        },
      },
    });
  }

  const ctxAllocHistory = document.getElementById('chartAllocationHistory');
  if (ctxAllocHistory) {
    new Chart(ctxAllocHistory, {
      type: 'bar',
      data: {
        labels: ['Oct', 'Nov', 'Déc', 'Jan', 'Fév', 'Mar'],
        datasets: [
          { label: 'Tech', data: [35, 36, 37, 38, 38, 38], backgroundColor: 'rgba(200,255,64,0.75)', borderRadius: 2 },
          { label: 'Finance', data: [20, 19, 19, 18, 18, 18], backgroundColor: 'rgba(96,165,250,0.7)', borderRadius: 2 },
          { label: 'Émergents', data: [12, 13, 13, 14, 14, 14], backgroundColor: 'rgba(74,222,128,0.7)', borderRadius: 2 },
          { label: 'Obligations', data: [18, 17, 17, 16, 16, 16], backgroundColor: 'rgba(240,240,240,0.18)', borderRadius: 2 },
          { label: 'Liquidités', data: [10, 10, 9, 8, 8, 8], backgroundColor: 'rgba(240,240,240,0.08)', borderRadius: 2 },
          { label: 'Commodités', data: [5, 5, 5, 6, 6, 6], backgroundColor: 'rgba(245,158,11,0.7)', borderRadius: 2 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: { boxWidth: 10, padding: 14, usePointStyle: true },
          },
          tooltip: {
            backgroundColor: '#111',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            padding: 12,
          },
        },
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: {
            stacked: true,
            grid: { color: 'rgba(255,255,255,0.05)' },
            ticks: { callback: v => `${v}%` },
          },
        },
      },
    });
  }
}
