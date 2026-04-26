/* ─── Constants ────────────────────────────────────────────────── */
const REPO   = 'sashaprs/Xenon';
const BRANCH = 'main';
const DEFAULT_PASS_HASH = '7f3b2e1a9c4d6f8e0b2a5c7d9e1f3b5a7c9d0e2f4a6b8c0d2e4f6a8b0c2d4e6'; // xenon2024

/* ─── State ────────────────────────────────────────────────────── */
let state = { articles: [], portfolio: {}, editingId: null };

/* ─── Utils ────────────────────────────────────────────────────── */
async function sha256(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function toast(msg, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast visible ${type}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('visible'), 3200);
}

function $(id) { return document.getElementById(id); }
function setView(v) {
  document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
  document.getElementById('view-' + v)?.classList.add('active');
  document.querySelectorAll('.sidebar-item').forEach(el => el.classList.toggle('active', el.dataset.view === v));
}

/* ─── GitHub API ───────────────────────────────────────────────── */
function getToken() { return localStorage.getItem('gh_token') || ''; }

async function ghGet(path) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}?ref=${BRANCH}&_=${Date.now()}`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${getToken()}`, Accept: 'application/vnd.github.v3+json' }
  });
  if (!r.ok) throw new Error(`GitHub GET failed: ${r.status}`);
  return r.json();
}

async function ghCommit(path, content, message) {
  let sha = '';
  try { const f = await ghGet(path); sha = f.sha; } catch {}
  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(content, null, 2))));
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, content: encoded, sha, branch: BRANCH })
  });
  if (!r.ok) {
    const err = await r.json();
    throw new Error(err.message || `GitHub commit failed: ${r.status}`);
  }
  return r.json();
}

function b64decode(b64) {
  return JSON.parse(new TextDecoder('utf-8').decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), c => c.charCodeAt(0))));
}

async function loadRemoteData() {
  try {
    const [af, pf] = await Promise.all([ghGet('data/articles.json'), ghGet('data/portfolio.json')]);
    state.articles = b64decode(af.content);
    state.portfolio = b64decode(pf.content);
  } catch {
    /* fallback to local fetch */
    const [a, p] = await Promise.all([fetch('data/articles.json').then(r=>r.json()), fetch('data/portfolio.json').then(r=>r.json())]);
    state.articles = a;
    state.portfolio = p;
  }
}

/* ─── Auth ─────────────────────────────────────────────────────── */
async function fetchRemoteHash() {
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${REPO}/main/data/config.json?_=${Date.now()}`, { cache: 'no-store' });
    if (r.ok) { const c = await r.json(); return c.pwHash || null; }
  } catch {}
  return null;
}

async function getStoredHash() {
  const remote = await fetchRemoteHash();
  if (remote) { localStorage.setItem('pw_hash', remote); return remote; }
  return localStorage.getItem('pw_hash') || DEFAULT_PASS_HASH;
}

async function checkAuth() {
  if (localStorage.getItem('admin_session') === '1') {
    showApp();
  } else {
    $('loginScreen').style.display = 'flex';
    $('adminApp').style.display = 'none';
  }
}

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const pw = $('loginPassword').value;
  const hash = await sha256(pw);
  const stored = await getStoredHash();
  if (hash === stored) {
    localStorage.setItem('admin_session', '1');
    showApp();
  } else {
    $('loginError').style.display = 'block';
  }
});

$('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem('admin_session');
  location.reload();
});

async function showApp() {
  $('loginScreen').style.display = 'none';
  $('adminApp').style.display = 'flex';
  await loadRemoteData();
  renderArticlesList();
  loadPortfolioForm();
  loadAboutForm();
  loadSettings();
}

/* ─── Sidebar navigation ───────────────────────────────────────── */
document.querySelectorAll('.sidebar-item').forEach(btn => {
  btn.addEventListener('click', () => {
    const v = btn.dataset.view;
    setView(v);
    document.querySelectorAll('.sidebar-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

/* ─── Articles list ────────────────────────────────────────────── */
function renderArticlesList() {
  const list = $('articlesList');
  $('articlesCount').textContent = `${state.articles.length} article${state.articles.length > 1 ? 's' : ''}`;
  if (!state.articles.length) { list.innerHTML = '<p class="mono" style="color:var(--muted);padding:20px 0">Aucun article. Créez-en un.</p>'; return; }
  list.innerHTML = state.articles.map(a => `
    <div class="article-row">
      <div class="article-row-thumb">
        ${a.image ? `<img src="${a.image}" alt="" />` : ''}
      </div>
      <div class="article-row-info">
        <div class="article-row-title">${a.title}</div>
        <div class="article-row-meta">${a.sector} · ${a.date}</div>
      </div>
      ${a.featured ? '<span class="article-row-featured mono">★ Featured</span>' : ''}
      <button class="article-row-edit" data-id="${a.id}">Modifier</button>
      <button class="article-row-delete" data-id="${a.id}" title="Supprimer">✕</button>
    </div>`).join('');
  list.querySelectorAll('.article-row-edit').forEach(btn => {
    btn.addEventListener('click', () => openArticleForm(parseInt(btn.dataset.id)));
  });
  list.querySelectorAll('.article-row-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = parseInt(btn.dataset.id);
      const a = state.articles.find(x => x.id === id);
      if (!confirm(`Supprimer "${a?.title}" ?`)) return;
      state.articles = state.articles.filter(x => x.id !== id);
      try {
        await ghCommit('data/articles.json', state.articles, `Delete article: ${a?.title}`);
        toast('Article supprimé.', 'success');
      } catch (err) {
        toast('Erreur GitHub : ' + err.message, 'error');
      }
      renderArticlesList();
    });
  });
}

$('newArticleBtn').addEventListener('click', () => openArticleForm(null));
$('backToList').addEventListener('click', () => { setView('articles'); $('sidebar-item[data-view="articles"]'); document.querySelector('[data-view="articles"]').classList.add('active'); });

/* ─── Article image repos state ────────────────────────────────── */
let artMode = 'landscape';
let artPosX = 50, artPosY = 20;
let artDragging = false, artDragStartX, artDragStartY, artDragStartPosX, artDragStartPosY;
let artStoredUrl = '';

function setArtMode(mode) {
  artMode = mode;
  document.querySelectorAll('[data-artmode]').forEach(b => b.classList.toggle('active', b.dataset.artmode === mode));
  const c = $('artReposContainer');
  if (c) { c.classList.toggle('portrait', mode === 'portrait'); c.classList.toggle('landscape', mode === 'landscape'); }
}

function updateArtPos(x, y) {
  artPosX = Math.max(0, Math.min(100, x));
  artPosY = Math.max(0, Math.min(100, y));
  const img = $('artReposImg');
  if (img) img.style.objectPosition = `${artPosX}% ${artPosY}%`;
  if ($('artPosDisplay')) $('artPosDisplay').textContent = `${Math.round(artPosX)} · ${Math.round(artPosY)}`;
}

function showArtRepos(src) {
  $('artReposImg').src = src;
  $('artReposImg').style.objectPosition = `${artPosX}% ${artPosY}%`;
  $('artUploadField').style.display = 'none';
  $('artReposField').style.display = 'block';
}

function showArtUpload() {
  $('artUploadField').style.display = 'block';
  $('artReposField').style.display = 'none';
  artStoredUrl = '';
  $('imageUrl').value = '';
  $('imageFile').value = '';
}

document.querySelectorAll('[data-artmode]').forEach(btn => btn.addEventListener('click', () => setArtMode(btn.dataset.artmode)));
$('artChangePhoto').addEventListener('click', showArtUpload);
$('imageUrl').addEventListener('blur', e => { const v = e.target.value.trim(); if (v) { artStoredUrl = v; showArtRepos(v); } });

const artReposEl = $('artReposContainer');
artReposEl.addEventListener('mousedown', e => {
  artDragging = true; artDragStartX = e.clientX; artDragStartY = e.clientY;
  artDragStartPosX = artPosX; artDragStartPosY = artPosY; e.preventDefault();
});
document.addEventListener('mousemove', e => {
  if (!artDragging) return;
  const rect = artReposEl.getBoundingClientRect();
  updateArtPos(artDragStartPosX - (e.clientX - artDragStartX) / rect.width * 100, artDragStartPosY - (e.clientY - artDragStartY) / rect.height * 100);
});
document.addEventListener('mouseup', () => { artDragging = false; });
artReposEl.addEventListener('touchstart', e => {
  artDragging = true; artDragStartX = e.touches[0].clientX; artDragStartY = e.touches[0].clientY;
  artDragStartPosX = artPosX; artDragStartPosY = artPosY;
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!artDragging) return;
  const rect = artReposEl.getBoundingClientRect();
  updateArtPos(artDragStartPosX - (e.touches[0].clientX - artDragStartX) / rect.width * 100, artDragStartPosY - (e.touches[0].clientY - artDragStartY) / rect.height * 100);
  e.preventDefault();
}, { passive: false });
document.addEventListener('touchend', () => { artDragging = false; });

function openArticleForm(id) {
  state.editingId = id;
  $('formTitle').textContent = id ? 'Modifier l\'article' : 'Nouvel article';
  $('deleteArticleBtn').style.display = id ? 'inline-flex' : 'none';
  setView('article-form');

  // Reset fields
  $('aTitle').value = ''; $('aSubtitle').value = ''; $('aExcerpt').value = '';
  $('aSector').value = ''; $('aDate').value = ''; $('aContent').value = '';
  $('aFeatured').checked = false;
  // Reset image state
  artPosX = 50; artPosY = 20; artStoredUrl = '';
  setArtMode('landscape');
  showArtUpload();
  updateArtPos(50, 20);

  if (id) {
    const a = state.articles.find(x => x.id === id);
    if (!a) return;
    $('aTitle').value = a.title;
    $('aSubtitle').value = a.subtitle || '';
    $('aExcerpt').value = a.excerpt;
    $('aSector').value = a.sector;
    $('aDate').value = a.date;
    $('aContent').value = a.content;
    $('aFeatured').checked = a.featured;
    if (a.imageMode) setArtMode(a.imageMode);
    if (a.imagePosX !== undefined) artPosX = a.imagePosX;
    if (a.imagePosY !== undefined) artPosY = a.imagePosY;
    if (a.image) { artStoredUrl = a.image; showArtRepos(a.image); updateArtPos(artPosX, artPosY); }
  }
}

async function uploadImageToGitHub(file) {
  if (!getToken()) throw new Error('Token GitHub manquant. Configurez-le dans Paramètres.');
  const ext = file.name.split('.').pop().toLowerCase();
  const filename = `${Date.now()}.${ext}`;
  const path = `assets/images/${filename}`;

  // Convert to base64
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.slice(i, i + 8192));
  }
  const base64 = btoa(binary);

  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `Upload image: ${filename}`, content: base64, branch: BRANCH })
  });
  if (!r.ok) { const e = await r.json(); throw new Error(e.message || 'Erreur upload'); }
  return path; // e.g. "assets/images/1234567890.jpg"
}

async function handleImageFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const blobUrl = URL.createObjectURL(file);
  artStoredUrl = '';
  showArtRepos(blobUrl);
  toast('Upload en cours…', 'info');
  try {
    const path = await uploadImageToGitHub(file);
    artStoredUrl = path;
    toast('Image uploadée.', 'success');
  } catch (err) {
    URL.revokeObjectURL(blobUrl);
    toast('Erreur upload : ' + err.message, 'error');
    showArtUpload();
  }
}

$('imageFile').addEventListener('change', e => handleImageFile(e.target.files[0]));

const dropArea = $('imageUploadArea');
dropArea.addEventListener('dragover', e => { e.preventDefault(); dropArea.style.borderColor = 'var(--accent)'; });
dropArea.addEventListener('dragleave', () => { dropArea.style.borderColor = ''; });
dropArea.addEventListener('drop', e => { e.preventDefault(); dropArea.style.borderColor = ''; handleImageFile(e.dataTransfer.files[0]); });

/* save article */
$('saveArticleBtn').addEventListener('click', async () => {
  const title = $('aTitle').value.trim();
  const excerpt = $('aExcerpt').value.trim();
  const sector = $('aSector').value.trim();
  const content = $('aContent').value.trim();
  if (!title || !excerpt || !sector || !content) { toast('Remplissez les champs obligatoires (*)', 'error'); return; }

  const article = {
    id: state.editingId || (Math.max(0, ...state.articles.map(a => a.id)) + 1),
    featured: $('aFeatured').checked,
    title, subtitle: $('aSubtitle').value.trim(),
    excerpt, sector,
    date: $('aDate').value.trim() || new Date().toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }),
    image: artStoredUrl || $('imageUrl').value.trim(),
    imageMode: artMode,
    imagePosX: Math.round(artPosX),
    imagePosY: Math.round(artPosY),
    content,
  };

  if (state.editingId) {
    const idx = state.articles.findIndex(a => a.id === state.editingId);
    state.articles[idx] = article;
  } else {
    state.articles.unshift(article);
  }

  $('saveArticleBtn').textContent = 'Publication…';
  $('saveArticleBtn').disabled = true;
  try {
    await ghCommit('data/articles.json', state.articles, `${state.editingId ? 'Update' : 'Add'} article: ${title}`);
    toast('Article publié ! Vercel déploie en ~30s.', 'success');
    renderArticlesList();
    setView('articles');
    document.querySelector('[data-view="articles"]').classList.add('active');
  } catch (err) {
    toast('Erreur GitHub : ' + err.message, 'error');
  } finally {
    $('saveArticleBtn').textContent = 'Sauvegarder & publier';
    $('saveArticleBtn').disabled = false;
  }
});

/* delete article */
$('deleteArticleBtn').addEventListener('click', async () => {
  if (!confirm('Supprimer cet article ?')) return;
  state.articles = state.articles.filter(a => a.id !== state.editingId);
  try {
    await ghCommit('data/articles.json', state.articles, 'Delete article');
    toast('Article supprimé.', 'success');
    renderArticlesList();
    setView('articles');
    document.querySelector('[data-view="articles"]').classList.add('active');
  } catch (err) {
    toast('Erreur GitHub : ' + err.message, 'error');
  }
});

/* ─── Portfolio form ───────────────────────────────────────────── */
document.querySelectorAll('.ptab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.ptab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.ptab-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    $('ptab-' + tab.dataset.ptab)?.classList.add('active');
  });
});

function loadPortfolioForm() {
  const p = state.portfolio;
  if (!p.kpis) return;
  $('kYtd').value = p.kpis.ytd || '';
  $('kYtdPos').checked = p.kpis.ytdPositive !== false;
  $('kOneYear').value = p.kpis.oneYear || '';
  $('kOneYearPos').checked = p.kpis.oneYearPositive !== false;
  $('kDrawdown').value = p.kpis.maxDrawdown || '';
  $('kDrawdownPos').checked = !!p.kpis.maxDrawdownPositive;
  $('kSharpe').value = p.kpis.sharpe || '';
  $('kSharpeNeutral').checked = p.kpis.sharpePositive === null || p.kpis.sharpePositive === undefined;
  $('kVol').value = p.kpis.volatility || '';
  $('kVolNeutral').checked = p.kpis.volatilityPositive === null || p.kpis.volatilityPositive === undefined;
  $('kAlpha').value = p.kpis.alpha || '';
  $('kAlphaPos').checked = p.kpis.alphaPositive !== false;
  renderHoldingsAdmin(p.holdings || []);
  renderAllocAdmin('allocAsset', p.allocationByAsset || []);
  renderAllocAdmin('allocGeo', p.allocationByGeo || []);
}

/* ─── Sectors list ─────────────────────────────────────────────── */
const SECTORS = ['Tech','Finance','Santé','Énergie','Consommation','Industrie','Matériaux',
  'Services','Immobilier','Télécom','Semi','IA / AI','Émergents','ETF','Oblig.','Crypto',
  'Commodités','E-comm','Autre'];

function sectorOptions(current) {
  return `<option value="">— Secteur —</option>` +
    SECTORS.map(s => `<option${s === current ? ' selected' : ''}>${s}</option>`).join('');
}

/* ─── Live price fetch ─────────────────────────────────────────── */
async function fetchLivePrice(ticker) {
  try {
    const r = await fetch(`/api/price?ticker=${encodeURIComponent(ticker)}&range=1d`, { cache: 'no-store' });
    if (!r.ok) return null;
    const data = await r.json();
    const result = data.chart?.result?.[0];
    if (!result) return null;
    return { price: result.meta.regularMarketPrice, currency: result.meta.currency || 'USD' };
  } catch { return null; }
}

function fmt(n) { return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function computeRowPnl(tr, i, price, sym) {
  const entry = parseFloat(tr.querySelector('.h-entry')?.value.replace(/[^0-9.]/g, ''));
  const qty   = parseFloat(tr.querySelector('.h-qty')?.value) || 0;
  if (!entry) return;
  const pct      = (price - entry) / entry * 100;
  const positive = pct >= 0;
  const pctStr   = `${positive ? '+' : ''}${pct.toFixed(1)}%`;
  const pnlAbs   = (price - entry) * qty;
  const pnlStr   = qty ? `${positive ? '+' : ''}${sym}${fmt(Math.abs(pnlAbs))}` : `${positive ? '+' : ''}${sym}${fmt(Math.abs(price - entry))}`;
  tr.dataset.pnl    = pnlStr;
  tr.dataset.pnlPct = pctStr;
  tr.dataset.positive = positive;
  const pnlAbsEl = $(`hpnlabs-${i}`);
  const pnlPctEl = $(`hpnlpct-${i}`);
  if (pnlAbsEl) { pnlAbsEl.textContent = pnlStr; pnlAbsEl.className = `pnl-live mono ${positive ? 'positive' : 'negative'}`; }
  if (pnlPctEl) { pnlPctEl.textContent = pctStr; pnlPctEl.className = `pnl-live mono ${positive ? 'positive' : 'negative'}`; }
  updatePortfolioSummary();
}

async function applyLivePriceToRow(tr, i) {
  const ticker = tr.querySelector('.h-ticker')?.value.trim().toUpperCase();
  if (!ticker) return;
  const priceEl = $(`hprice-${i}`);
  if (priceEl) { priceEl.textContent = '…'; priceEl.className = 'price-live mono fetching'; }
  const result = await fetchLivePrice(ticker);
  if (!result) { if (priceEl) { priceEl.textContent = '—'; priceEl.className = 'price-live mono'; } return; }
  const sym      = result.currency === 'EUR' ? '€' : '$';
  const price    = result.price;
  const priceStr = `${sym}${fmt(price)}`;
  if (priceEl) { priceEl.textContent = priceStr; priceEl.className = 'price-live mono'; }
  tr.dataset.currentPrice = priceStr;
  tr.dataset.rawPrice = price;
  tr.dataset.sym = sym;
  computeRowPnl(tr, i, price, sym);
  updateWeights();
}

function updateWeights() {
  const rows = Array.from($('holdingsAdminBody').querySelectorAll('tr'));
  let total = 0;
  rows.forEach(tr => {
    const qty   = parseFloat(tr.querySelector('.h-qty')?.value) || 0;
    const price = parseFloat(tr.dataset.rawPrice) || 0;
    if (qty > 0 && price > 0) total += qty * price;
  });
  if (total <= 0) return;
  rows.forEach(tr => {
    const i     = parseInt(tr.dataset.i);
    const qty   = parseFloat(tr.querySelector('.h-qty')?.value) || 0;
    const price = parseFloat(tr.dataset.rawPrice) || 0;
    if (qty <= 0 || price <= 0) return;
    const w = ((qty * price) / total * 100).toFixed(1) + '%';
    const weightEl = $(`hweight-${i}`);
    if (weightEl) weightEl.textContent = w;
    tr.dataset.computedWeight = w;
  });
  updatePortfolioSummary();
}

function updatePortfolioSummary() {
  const rows = Array.from($('holdingsAdminBody').querySelectorAll('tr'));
  let totalCurrent = 0, totalEntry = 0, hasPrices = false;
  rows.forEach(tr => {
    const qty    = parseFloat(tr.querySelector('.h-qty')?.value) || 0;
    const price  = parseFloat(tr.dataset.rawPrice) || 0;
    const entry  = parseFloat(tr.querySelector('.h-entry')?.value.replace(/[^0-9.]/g, '')) || 0;
    if (price > 0 && qty > 0) { hasPrices = true; totalCurrent += qty * price; totalEntry += qty * entry; }
  });
  const summaryEl = $('portfolioSummary');
  if (!summaryEl) return;
  if (!hasPrices) { summaryEl.style.display = 'none'; return; }
  summaryEl.style.display = 'flex';
  const pnl = totalCurrent - totalEntry;
  const pct = totalEntry > 0 ? (pnl / totalEntry * 100).toFixed(1) : 0;
  const pos = pnl >= 0;
  $('psTotalValue').textContent = `$${totalCurrent.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}`;
  $('psTotalPnl').textContent   = `${pos ? '+' : ''}$${Math.abs(pnl).toLocaleString('fr-FR', { maximumFractionDigits: 0 })}`;
  $('psTotalPnl').className     = `ps-value ${pos ? 'positive' : 'negative'}`;
  $('psTotalPct').textContent   = `(${pos ? '+' : ''}${pct}%)`;
  $('psTotalPct').className     = `ps-pct mono ${pos ? 'positive' : 'negative'}`;
}

/* ─── Holdings admin ───────────────────────────────────────────── */
function renderHoldingsAdmin(holdings) {
  const tbody = $('holdingsAdminBody');
  tbody.innerHTML = holdings.map((h, i) => {
    /* seed rawPrice from stored data so weights/P&L work before any live fetch */
    const rawPrice = parseFloat((h.currentPrice || '').replace(/[^0-9.]/g, '')) || 0;
    const sym      = (h.currentPrice || '').includes('€') ? '€' : '$';
    const pos      = h.positive;
    return `
    <tr data-i="${i}" data-raw-price="${rawPrice}" data-sym="${sym}"
        data-current-price="${h.currentPrice || ''}" data-pnl="${h.pnl || ''}"
        data-pnl-pct="${h.pnlPct || ''}" data-positive="${pos}">
      <td><input class="h-name" value="${h.name || ''}" placeholder="Nom" /></td>
      <td><input class="h-ticker" value="${h.ticker || ''}" placeholder="TICK" style="text-transform:uppercase" /></td>
      <td><select class="h-sector field-select-sm">${sectorOptions(h.sector || '')}</select></td>
      <td><input class="h-qty" type="number" min="0" value="${h.quantity || ''}" placeholder="0" style="width:60px" /></td>
      <td><span class="weight-live mono" id="hweight-${i}">${h.weight || '—'}</span></td>
      <td><input class="h-entry" value="${h.entryPrice || ''}" placeholder="$100" /></td>
      <td><span class="price-live mono" id="hprice-${i}">${h.currentPrice || '—'}</span></td>
      <td><span class="pnl-live mono ${pos ? 'positive' : pos === false ? 'negative' : ''}" id="hpnlabs-${i}">${h.pnl || '—'}</span></td>
      <td><span class="pnl-live mono ${pos ? 'positive' : pos === false ? 'negative' : ''}" id="hpnlpct-${i}">${h.pnlPct || '—'}</span></td>
      <td><button class="delete-row" data-i="${i}">✕</button></td>
    </tr>`;
  }).join('');

  /* re-calculate weights from stored prices on load */
  updateWeights();
  updatePortfolioSummary();

  tbody.querySelectorAll('tr').forEach((tr, i) => {
    tr.querySelector('.h-ticker').addEventListener('blur', () => applyLivePriceToRow(tr, i));

    tr.querySelector('.h-qty').addEventListener('input', () => {
      const price = parseFloat(tr.dataset.rawPrice);
      const sym   = tr.dataset.sym || '$';
      if (price) computeRowPnl(tr, i, price, sym);
      updateWeights();
    });

    tr.querySelector('.h-entry').addEventListener('blur', () => {
      const price = parseFloat(tr.dataset.rawPrice);
      const sym   = tr.dataset.sym || '$';
      if (price) computeRowPnl(tr, i, price, sym);
    });

    const deleteBtn = tr.querySelector('.delete-row');
    deleteBtn.addEventListener('click', () => {
      const h = collectHoldings(); h.splice(parseInt(deleteBtn.dataset.i), 1); renderHoldingsAdmin(h);
    });
  });
}

function collectHoldings() {
  return Array.from($('holdingsAdminBody').querySelectorAll('tr')).map(tr => {
    const weightEl = $(`hweight-${parseInt(tr.dataset.i)}`);
    return {
      name:         tr.querySelector('.h-name').value,
      ticker:       tr.querySelector('.h-ticker').value,
      sector:       tr.querySelector('.h-sector').value,
      quantity:     parseFloat(tr.querySelector('.h-qty').value) || 0,
      weight:       tr.dataset.computedWeight || weightEl?.textContent || tr.querySelector('.h-weight')?.value || '',
      entryPrice:   tr.querySelector('.h-entry').value,
      currentPrice: tr.dataset.currentPrice || '',
      pnl:          tr.dataset.pnl || '',
      pnlPct:       tr.dataset.pnlPct || '',
      positive:     tr.dataset.positive !== 'false',
    };
  });
}

$('addHoldingBtn').addEventListener('click', () => {
  const h = collectHoldings();
  h.push({ name: '', ticker: '', sector: '', quantity: 0, weight: '', entryPrice: '', currentPrice: '', pnl: '', pnlPct: '', positive: true });
  renderHoldingsAdmin(h);
});

$('refreshPricesBtn').addEventListener('click', async () => {
  const btn = $('refreshPricesBtn');
  btn.textContent = '⟳ Actualisation…';
  btn.disabled = true;
  const rows = Array.from($('holdingsAdminBody').querySelectorAll('tr'));
  for (const tr of rows) await applyLivePriceToRow(tr, parseInt(tr.dataset.i));
  updateWeights();
  btn.textContent = '⟳ Actualiser les prix';
  btn.disabled = false;
  toast('Prix actualisés.', 'success');
});

/* allocation admin */
function renderAllocAdmin(containerId, items) {
  const c = $(containerId);
  c.innerHTML = items.map((item, i) => `
    <div class="alloc-row" data-i="${i}">
      <input type="text" class="field-input" value="${item.label}" placeholder="Libellé" style="flex:1" />
      <input type="number" class="field-input" value="${item.value}" placeholder="%" min="0" max="100" style="width:80px" />
      <button class="alloc-remove" data-c="${containerId}" data-i="${i}">✕</button>
    </div>`).join('');
  c.querySelectorAll('.alloc-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      const items = collectAlloc(btn.dataset.c);
      items.splice(parseInt(btn.dataset.i), 1);
      renderAllocAdmin(btn.dataset.c, items);
    });
  });
}

function collectAlloc(containerId) {
  return Array.from($(containerId).querySelectorAll('.alloc-row')).map(row => {
    const inputs = row.querySelectorAll('input');
    return { label: inputs[0].value, value: parseFloat(inputs[1].value) || 0 };
  });
}

$('addAllocAsset').addEventListener('click', () => { const items = collectAlloc('allocAsset'); items.push({ label: '', value: 0 }); renderAllocAdmin('allocAsset', items); });
$('addAllocGeo').addEventListener('click', () => { const items = collectAlloc('allocGeo'); items.push({ label: '', value: 0 }); renderAllocAdmin('allocGeo', items); });

$('savePortfolioBtn').addEventListener('click', async () => {
  const p = state.portfolio;
  p.kpis = {
    ytd: $('kYtd').value, ytdPositive: $('kYtdPos').checked,
    oneYear: $('kOneYear').value, oneYearPositive: $('kOneYearPos').checked,
    maxDrawdown: $('kDrawdown').value, maxDrawdownPositive: $('kDrawdownPos').checked,
    sharpe: $('kSharpe').value, sharpePositive: $('kSharpeNeutral').checked ? null : true,
    volatility: $('kVol').value, volatilityPositive: $('kVolNeutral').checked ? null : true,
    alpha: $('kAlpha').value, alphaPositive: $('kAlphaPos').checked,
  };
  p.holdings = collectHoldings();

  /* compute and store portfolio totals */
  let totalCurrent = 0, totalEntry = 0;
  p.holdings.forEach(h => {
    const qty   = parseFloat(h.quantity) || 0;
    const price = parseFloat((h.currentPrice || '').replace(/[^0-9.]/g, ''));
    const entry = parseFloat((h.entryPrice  || '').replace(/[^0-9.]/g, ''));
    totalCurrent += qty * price; totalEntry += qty * entry;
  });
  if (totalCurrent > 0) {
    const pnl = totalCurrent - totalEntry;
    const pos = pnl >= 0;
    p.kpis.totalValue       = `$${Math.round(totalCurrent).toLocaleString('fr-FR')}`;
    p.kpis.totalPnl         = `${pos ? '+' : ''}$${Math.abs(Math.round(pnl)).toLocaleString('fr-FR')}`;
    p.kpis.totalPnlPositive = pos;
  }

  p.allocationByAsset = collectAlloc('allocAsset');
  p.allocationByGeo = collectAlloc('allocGeo');

  $('savePortfolioBtn').textContent = 'Publication…';
  $('savePortfolioBtn').disabled = true;
  try {
    await ghCommit('data/portfolio.json', p, 'Update portfolio data');
    toast('Portfolio publié ! Vercel déploie en ~30s.', 'success');
  } catch (err) {
    toast('Erreur GitHub : ' + err.message, 'error');
  } finally {
    $('savePortfolioBtn').textContent = 'Sauvegarder & publier';
    $('savePortfolioBtn').disabled = false;
  }
});

/* ─── À propos ─────────────────────────────────────────────────── */
let abMode = 'portrait';
let abPosX = 50, abPosY = 20;
let abDragging = false, abDragStartX, abDragStartY, abDragStartPosX, abDragStartPosY;
let abStoredUrl = '';

function setAbMode(mode) {
  abMode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  const c = $('abReposContainer');
  if (c) { c.classList.toggle('portrait', mode === 'portrait'); c.classList.toggle('landscape', mode === 'landscape'); }
}

function updateAbPos(x, y) {
  abPosX = Math.max(0, Math.min(100, x));
  abPosY = Math.max(0, Math.min(100, y));
  const img = $('abReposImg');
  if (img) img.style.objectPosition = `${abPosX}% ${abPosY}%`;
  $('abPosDisplay').textContent = `${Math.round(abPosX)} · ${Math.round(abPosY)}`;
}

function showAbRepos(src) {
  const img = $('abReposImg');
  img.src = src;
  img.style.objectPosition = `${abPosX}% ${abPosY}%`;
  $('abUploadField').style.display = 'none';
  $('abReposField').style.display = 'block';
}

function showAbUpload() {
  $('abUploadField').style.display = 'block';
  $('abReposField').style.display = 'none';
  abStoredUrl = '';
}

async function handleAbFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const blobUrl = URL.createObjectURL(file);
  showAbRepos(blobUrl);
  abStoredUrl = '';
  toast('Upload en cours…', 'info');
  try {
    const path = await uploadImageToGitHub(file);
    abStoredUrl = path;
    toast('Photo uploadée.', 'success');
  } catch (err) {
    URL.revokeObjectURL(blobUrl);
    toast('Erreur upload : ' + err.message, 'error');
    showAbUpload();
  }
}

// Mode buttons
document.querySelectorAll('.mode-btn').forEach(btn => btn.addEventListener('click', () => setAbMode(btn.dataset.mode)));

// Change photo
$('abChangePhoto').addEventListener('click', showAbUpload);

// URL input
$('abImageUrl').addEventListener('blur', e => {
  const v = e.target.value.trim();
  if (v) { abStoredUrl = v; showAbRepos(v); }
});

// File input
$('abImageFile').addEventListener('change', e => handleAbFile(e.target.files[0]));

// Drop zone
const abDropZone = $('abDropZone');
abDropZone.addEventListener('dragover', e => { e.preventDefault(); abDropZone.style.borderColor = 'var(--accent)'; });
abDropZone.addEventListener('dragleave', () => { abDropZone.style.borderColor = ''; });
abDropZone.addEventListener('drop', e => { e.preventDefault(); abDropZone.style.borderColor = ''; handleAbFile(e.dataTransfer.files[0]); });

// Drag-to-reposition
const reposEl = $('abReposContainer');

function abDragStart(cx, cy) {
  abDragging = true;
  abDragStartX = cx; abDragStartY = cy;
  abDragStartPosX = abPosX; abDragStartPosY = abPosY;
}
function abDragMove(cx, cy) {
  if (!abDragging) return;
  const rect = reposEl.getBoundingClientRect();
  const dx = (cx - abDragStartX) / rect.width * 100;
  const dy = (cy - abDragStartY) / rect.height * 100;
  updateAbPos(abDragStartPosX - dx, abDragStartPosY - dy);
}

reposEl.addEventListener('mousedown', e => { abDragStart(e.clientX, e.clientY); e.preventDefault(); });
document.addEventListener('mousemove', e => abDragMove(e.clientX, e.clientY));
document.addEventListener('mouseup', () => { abDragging = false; });

reposEl.addEventListener('touchstart', e => { abDragStart(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
document.addEventListener('touchmove', e => { if (abDragging) { abDragMove(e.touches[0].clientX, e.touches[0].clientY); e.preventDefault(); } }, { passive: false });
document.addEventListener('touchend', () => { abDragging = false; });

async function loadAboutForm() {
  try {
    const f = await ghGet('data/about.json');
    const ab = b64decode(f.content);
    $('abName').value = ab.name || '';
    $('abRole').value = ab.role || '';
    $('abText').value = ab.text || '';
    if (ab.mode) setAbMode(ab.mode);
    if (ab.posX !== undefined) abPosX = ab.posX;
    if (ab.posY !== undefined) abPosY = ab.posY;
    if (ab.photo) { abStoredUrl = ab.photo; showAbRepos(ab.photo); updateAbPos(abPosX, abPosY); }
  } catch { /* file may not exist yet */ }
}

$('saveAboutBtn').addEventListener('click', async () => {
  const photo = abStoredUrl || $('abImageUrl').value.trim();
  const about = { photo, mode: abMode, posX: Math.round(abPosX), posY: Math.round(abPosY), name: $('abName').value.trim(), role: $('abRole').value.trim(), text: $('abText').value.trim() };
  $('saveAboutBtn').textContent = 'Publication…';
  $('saveAboutBtn').disabled = true;
  try {
    await ghCommit('data/about.json', about, 'Update about section');
    toast('À propos publié ! Vercel déploie en ~30s.', 'success');
  } catch (err) {
    toast('Erreur GitHub : ' + err.message, 'error');
  } finally {
    $('saveAboutBtn').textContent = 'Sauvegarder & publier';
    $('saveAboutBtn').disabled = false;
  }
});

/* ─── Settings ─────────────────────────────────────────────────── */
function loadSettings() {
  const token = localStorage.getItem('gh_token') || '';
  $('ghToken').value = token ? '••••••••••••••••' : '';
  $('tokenStatus').textContent = token ? '✓ Token enregistré' : '';
}

$('saveTokenBtn').addEventListener('click', () => {
  const val = $('ghToken').value.trim();
  if (!val || val.startsWith('•')) { toast('Entrez un nouveau token', 'error'); return; }
  localStorage.setItem('gh_token', val);
  $('ghToken').value = '••••••••••••••••';
  $('tokenStatus').textContent = '✓ Token enregistré';
  toast('Token enregistré.', 'success');
});

$('changePasswordBtn').addEventListener('click', async () => {
  const np = $('newPassword').value;
  const cp = $('confirmPassword').value;
  if (!np) { toast('Entrez un mot de passe', 'error'); return; }
  if (np !== cp) { toast('Les mots de passe ne correspondent pas', 'error'); return; }
  if (!getToken()) { toast('Token GitHub requis pour sauvegarder le mot de passe', 'error'); return; }
  const hash = await sha256(np);
  $('changePasswordBtn').textContent = 'Enregistrement…';
  $('changePasswordBtn').disabled = true;
  try {
    await ghCommit('data/config.json', { pwHash: hash }, 'Update admin password');
    localStorage.setItem('pw_hash', hash);
    $('newPassword').value = '';
    $('confirmPassword').value = '';
    toast('Mot de passe modifié et sauvegardé.', 'success');
  } catch (err) {
    toast('Erreur GitHub : ' + err.message, 'error');
  } finally {
    $('changePasswordBtn').textContent = 'Changer le mot de passe';
    $('changePasswordBtn').disabled = false;
  }
});

/* ─── Boot ─────────────────────────────────────────────────────── */
checkAuth();
