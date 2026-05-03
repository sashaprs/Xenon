/* ─── Constants ────────────────────────────────────────────────── */
const REPO   = 'sashaprs/Xenon';
const BRANCH = 'main';
const DEFAULT_PASS_HASH = 'f73ee868e4708353734e24bccd9de84ae5e46fe8629d19ae85479741f0bfef50'; // xenon2024

/* ─── Date helpers ─────────────────────────────────────────────── */
const MONTHS_FR = ['Jan','Fév','Mar','Avr','Mai','Jui','Juil','Aoû','Sep','Oct','Nov','Déc'];

function populateYearSelect(el, selected) {
  if (!el) return;
  const cur = new Date().getFullYear();
  let html = '';
  for (let y = 2020; y <= cur + 3; y++) {
    html += `<option value="${y}"${y === selected ? ' selected' : ''}>${y}</option>`;
  }
  el.innerHTML = html;
}

function parseDateStr(str) {
  const parts = (str || '').trim().split(' ');
  const month = MONTHS_FR.includes(parts[0]) ? parts[0] : MONTHS_FR[new Date().getMonth()];
  const year  = parseInt(parts[1]) || new Date().getFullYear();
  return { month, year };
}

function parseQuarterStr(str) {
  const parts = (str || '').trim().split(' ');
  const q    = ['Q1','Q2','Q3','Q4'].includes(parts[0]) ? parts[0] : 'Q1';
  const year = parseInt(parts[1]) || new Date().getFullYear();
  return { q, year };
}

function monthYearOptions(selectedMonth, selectedYear) {
  const monthSel = MONTHS_FR.map(m => `<option value="${m}"${m === selectedMonth ? ' selected' : ''}>${m}</option>`).join('');
  let yearSel = '';
  const cur = new Date().getFullYear();
  for (let y = 2020; y <= cur + 3; y++) {
    yearSel += `<option value="${y}"${y === selectedYear ? ' selected' : ''}>${y}</option>`;
  }
  return { monthSel, yearSel };
}

/* ─── State ────────────────────────────────────────────────────── */
let state = { articles: [], portfolio: {}, editingId: null, editingReportId: null };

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
  const headers = { Accept: 'application/vnd.github.v3+json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}?ref=${BRANCH}&_=${Date.now()}`, {
    cache: 'no-store', headers,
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
  const bust = '?_=' + Date.now();
  const [articles, portfolio] = await Promise.all([
    fetch('data/articles.json' + bust).then(r => r.json()),
    fetch('data/portfolio.json' + bust).then(r => r.json()),
  ]);
  state.articles  = articles;
  state.portfolio = portfolio;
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
  try { await loadRemoteData(); } catch (e) { console.error('loadRemoteData failed', e); }
  try { renderArticlesList(); } catch (e) { console.error('renderArticlesList failed', e); }
  try { loadPortfolioForm(); } catch (e) { console.error('loadPortfolioForm failed', e); }
  try { await loadAboutForm(); } catch (e) { console.error('loadAboutForm failed', e); }
  try { loadSettings(); } catch (e) { console.error('loadSettings failed', e); }
  try { renderReportingAdmin(); } catch (e) { console.error('renderReportingAdmin failed', e); }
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
$('backToList').addEventListener('click', () => { setView('articles'); document.querySelector('[data-view="articles"]').classList.add('active'); });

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
$('imageUrl').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim(); if (v) { artStoredUrl = v; showArtRepos(v); } } });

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

  $('aTitle').value = ''; $('aSubtitle').value = ''; $('aExcerpt').value = '';
  $('aSector').value = ''; $('aContent').value = ''; $('aSources').value = '';
  $('aFeatured').checked = false;
  { const d = parseDateStr(''); $('aDateMonth').value = d.month; populateYearSelect($('aDateYear'), d.year); }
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
    { const d = parseDateStr(a.date || ''); $('aDateMonth').value = d.month; populateYearSelect($('aDateYear'), d.year); }
    $('aContent').value = a.content;
    $('aSources').value = (a.sources || []).join('\n');
    $('aFeatured').checked = a.featured;
    if (a.imageMode) setArtMode(a.imageMode);
    if (a.imagePosX !== undefined) artPosX = a.imagePosX;
    if (a.imagePosY !== undefined) artPosY = a.imagePosY;
    if (a.image) { artStoredUrl = a.image; showArtRepos(a.image); updateArtPos(artPosX, artPosY); }
  }
}

async function uploadToGitHub(file, folder, label) {
  if (!getToken()) throw new Error('Token GitHub manquant. Configurez-le dans Paramètres.');
  const ext = file.name.split('.').pop().toLowerCase();
  const filename = `${Date.now()}.${ext}`;
  const path = `${folder}/${filename}`;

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
    body: JSON.stringify({ message: `Upload ${label}: ${filename}`, content: base64, branch: BRANCH })
  });
  if (!r.ok) { const e = await r.json(); throw new Error(e.message || 'Erreur upload'); }
  return path;
}

function uploadImageToGitHub(file) { return uploadToGitHub(file, 'assets/images', 'image'); }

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

/* ── inline image insert for content editor ── */
let insertImgFile = null;

$('insertImgFile').addEventListener('change', e => {
  insertImgFile = e.target.files[0] || null;
  $('insertImgName').textContent = insertImgFile ? insertImgFile.name : 'Aucun fichier sélectionné';
});

$('insertImgBtn').addEventListener('click', () => {
  $('insertImgPanel').style.display = 'block';
  insertImgFile = null;
  $('insertImgName').textContent = 'Aucun fichier sélectionné';
  $('insertImgCaption').value = '';
  $('insertImgFile').value = '';
});

$('insertImgCancel').addEventListener('click', () => {
  $('insertImgPanel').style.display = 'none';
});

$('insertImgConfirm').addEventListener('click', async () => {
  if (!insertImgFile) { toast('Choisissez une image d\'abord', 'error'); return; }
  const btn = $('insertImgConfirm');
  btn.textContent = 'Upload…'; btn.disabled = true;
  try {
    const path = await uploadToGitHub(insertImgFile, 'assets/images', 'image');
    const caption = $('insertImgCaption').value.trim();
    const tag = caption ? `[image: ${path} * ${caption}]` : `[image: ${path}]`;
    const ta = $('aContent');
    const start = ta.selectionStart;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(start);
    const prefix = before.length === 0 ? '' : (before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n');
    const suffix = after.length === 0 ? '' : (after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n');
    ta.value = before + prefix + tag + suffix + after;
    const pos = before.length + prefix.length + tag.length;
    ta.setSelectionRange(pos, pos);
    ta.focus();
    $('insertImgPanel').style.display = 'none';
    toast('Image insérée dans le contenu !', 'success');
  } catch(e) {
    toast(e.message, 'error');
  } finally {
    btn.textContent = 'Uploader & insérer'; btn.disabled = false;
  }
});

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
    date: `${$('aDateMonth').value} ${$('aDateYear').value}`,
    image: artStoredUrl || $('imageUrl').value.trim(),
    imageMode: artMode,
    imagePosX: Math.round(artPosX),
    imagePosY: Math.round(artPosY),
    content,
    sources: $('aSources').value.split('\n').map(s => s.trim()).filter(Boolean),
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
    if (tab.dataset.ptab === 'allocation') renderComputedAllocations();
    if (tab.dataset.ptab === 'holdings' && !window._holdingsPricesLoaded) autoRefreshPrices();
    if (tab.dataset.ptab === 'rendements') renderRendementsAdmin();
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
  renderRendementsAdmin();
  /* auto-fetch prices — run in background, don't block UI */
  autoRefreshPrices();
}

async function autoRefreshPrices() {
  if (window._holdingsPricesLoaded) return;
  window._holdingsPricesLoaded = true;
  const rows = Array.from($('holdingsAdminBody').querySelectorAll('tr'));
  if (!rows.length) return;
  const btn = $('refreshPricesBtn');
  if (btn) { btn.textContent = '⟳ Actualisation…'; btn.disabled = true; }
  for (const tr of rows) await applyLivePriceToRow(tr, parseInt(tr.dataset.i));
  updateWeights();
  if (btn) { btn.textContent = '⟳ Actualiser les prix'; btn.disabled = false; }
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
function getPriceApiKey() { return localStorage.getItem('price_api_key') || ''; }

async function fetchLivePrice(ticker) {
  try {
    const key = getPriceApiKey();
    const keyParam = key ? `&key=${encodeURIComponent(key)}` : '';
    const r = await fetch(`/api/price?ticker=${encodeURIComponent(ticker)}&range=1d${keyParam}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const data = await r.json();
    const result = data.chart?.result?.[0];
    if (!result) return null;
    return { price: result.meta.regularMarketPrice, currency: result.meta.currency || 'USD' };
  } catch { return null; }
}

/* ─── Quote info fetch (company profile) ──────────────────────── */
async function fetchQuoteInfo(ticker) {
  try {
    const r = await fetch(`/api/quote?ticker=${encodeURIComponent(ticker)}`, { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

function fmt(n) { return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function computeRowPnl(tr, i, price, sym) {
  const entry = parseFloat(tr.querySelector('.h-entry')?.value.replace(/[^0-9.]/g, ''));
  if (!entry) return;
  const pct      = (price - entry) / entry * 100;
  const positive = pct >= 0;
  const pctStr   = `${positive ? '+' : ''}${pct.toFixed(1)}%`;
  tr.dataset.pnlPct   = pctStr;
  tr.dataset.positive = positive;
  const pnlPctEl = $(`hpnlpct-${i}`);
  if (pnlPctEl) { pnlPctEl.textContent = pctStr; pnlPctEl.className = `pnl-live mono ${positive ? 'positive' : 'negative'}`; }
}

async function applyLivePriceToRow(tr, i) {
  const ticker = tr.querySelector('.h-ticker')?.value.trim().toUpperCase();
  if (!ticker) return;
  const priceEl = $(`hprice-${i}`);
  if (priceEl) { priceEl.textContent = '…'; priceEl.className = 'price-live mono fetching'; }

  /* fetch price and quote info in parallel */
  const [priceResult, quoteInfo] = await Promise.all([
    fetchLivePrice(ticker),
    fetchQuoteInfo(ticker),
  ]);

  /* auto-fill company info if available */
  if (quoteInfo) {
    const nameInput   = tr.querySelector('.h-name');
    const sectorSel   = tr.querySelector('.h-sector');
    if (nameInput && !nameInput.value.trim() && quoteInfo.name)   nameInput.value = quoteInfo.name;
    if (sectorSel && !sectorSel.value && quoteInfo.sector)        sectorSel.value = quoteInfo.sector;
    if (quoteInfo.country)           tr.dataset.country           = quoteInfo.country;
    if (quoteInfo.marketCapCategory) tr.dataset.marketCapCategory = quoteInfo.marketCapCategory;
    if (quoteInfo.pe != null)        tr.dataset.pe                = quoteInfo.pe;
    if (quoteInfo.dividendYield != null) tr.dataset.dividendYield = quoteInfo.dividendYield;

    /* show country badge */
    const flagEl = $(`hcountry-${i}`);
    if (flagEl && quoteInfo.country) flagEl.textContent = quoteInfo.country;
  }

  if (!priceResult) {
    if (priceEl) { priceEl.textContent = 'N/D'; priceEl.className = 'price-live mono price-error'; priceEl.title = 'Impossible de récupérer le prix'; }
    return;
  }
  const sym      = priceResult.currency === 'EUR' ? '€' : '$';
  const price    = priceResult.price;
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
}

/* ─── Holdings admin ───────────────────────────────────────────── */
function renderHoldingsAdmin(holdings) {
  const tbody = $('holdingsAdminBody');
  tbody.innerHTML = holdings.map((h, i) => {
    const rawPrice = parseFloat((h.currentPrice || '').replace(/[^0-9.]/g, '')) || 0;
    const sym      = (h.currentPrice || '').includes('€') ? '€' : '$';
    const pos      = h.positive;
    return `
    <tr data-i="${i}" data-raw-price="${rawPrice}" data-sym="${sym}"
        data-current-price="${h.currentPrice || ''}"
        data-pnl-pct="${h.pnlPct || ''}" data-positive="${pos}"
        data-country="${h.country || ''}" data-market-cap-category="${h.marketCapCategory || ''}"
        data-pe="${h.pe || ''}" data-dividend-yield="${h.dividendYield || ''}">
      <td><input class="h-name" value="${h.name || ''}" placeholder="Nom" /></td>
      <td>
        <input class="h-ticker" value="${h.ticker || ''}" placeholder="TICK" style="text-transform:uppercase" />
        <div class="h-country-badge mono" id="hcountry-${i}">${h.country || ''}</div>
      </td>
      <td><select class="h-sector field-select-sm">${sectorOptions(h.sector || '')}</select></td>
      <td><input class="h-qty" type="number" min="0" value="${h.quantity || ''}" placeholder="0" style="width:60px" /></td>
      <td><span class="weight-live mono" id="hweight-${i}">${h.weight || '—'}</span></td>
      <td><input class="h-entry" value="${h.entryPrice || ''}" placeholder="$100" /></td>
      <td><span class="price-live mono" id="hprice-${i}">${h.currentPrice || '—'}</span></td>
      <td><span class="pnl-live mono ${pos ? 'positive' : pos === false ? 'negative' : ''}" id="hpnlpct-${i}">${h.pnlPct || '—'}</span></td>
      <td><button class="delete-row" data-i="${i}">✕</button></td>
    </tr>`;
  }).join('');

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
      name:               tr.querySelector('.h-name').value,
      ticker:             tr.querySelector('.h-ticker').value,
      sector:             tr.querySelector('.h-sector').value,
      country:            tr.dataset.country || '',
      marketCapCategory:  tr.dataset.marketCapCategory || '',
      pe:                 tr.dataset.pe ? parseFloat(tr.dataset.pe) : null,
      dividendYield:      tr.dataset.dividendYield ? parseFloat(tr.dataset.dividendYield) : null,
      quantity:           parseFloat(tr.querySelector('.h-qty').value) || 0,
      weight:             tr.dataset.computedWeight || weightEl?.textContent || '',
      entryPrice:         tr.querySelector('.h-entry').value,
      currentPrice:       tr.dataset.currentPrice || '',
      pnlPct:             tr.dataset.pnlPct || '',
      positive:           tr.dataset.positive !== 'false',
    };
  });
}

$('addHoldingBtn').addEventListener('click', () => {
  const h = collectHoldings();
  h.push({ name: '', ticker: '', sector: '', country: '', marketCapCategory: '', pe: null, dividendYield: null,
    quantity: 0, weight: '', entryPrice: '', currentPrice: '', pnl: '', pnlPct: '', positive: true });
  renderHoldingsAdmin(h);
});

$('refreshPricesBtn').addEventListener('click', async () => {
  window._holdingsPricesLoaded = false; /* allow re-run */
  const btn = $('refreshPricesBtn');
  btn.textContent = '⟳ Actualisation…';
  btn.disabled = true;
  const rows = Array.from($('holdingsAdminBody').querySelectorAll('tr'));
  for (const tr of rows) await applyLivePriceToRow(tr, parseInt(tr.dataset.i));
  updateWeights();
  window._holdingsPricesLoaded = true;
  btn.textContent = '⟳ Actualiser les prix';
  btn.disabled = false;
  toast('Prix actualisés.', 'success');
});

/* ─── Compute allocations from holdings ────────────────────────── */
function computeAllocationsFromHoldings(holdings) {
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

  return { byAsset: toArr(bySector), byGeo: toArr(byCountry), byMarketCap: toArr(byMarketCap) };
}

function renderComputedAllocations() {
  const holdings = collectHoldings();
  const computed = computeAllocationsFromHoldings(holdings);

  const renderList = (id, items) => {
    const el = $(id);
    if (!el) return;
    if (!items || !items.length) { el.innerHTML = '<p class="mono" style="color:var(--muted);font-size:11px">Aucune donnée (actualisez les prix)</p>'; return; }
    el.innerHTML = items.map(item => `
      <div class="alloc-computed-row">
        <div class="alloc-computed-bar-wrap">
          <div class="alloc-computed-bar" style="width:${item.value}%"></div>
        </div>
        <span class="alloc-computed-label mono">${item.label}</span>
        <span class="alloc-computed-value mono">${item.value}%</span>
      </div>`).join('');
  };

  renderList('allocComputedAsset', computed?.byAsset);
  renderList('allocComputedGeo', computed?.byGeo);
  renderList('allocComputedCap', computed?.byMarketCap);
}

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

  /* collect monthly returns */
  const rendRows = collectRendements();
  p.monthlyReturns = { labels: rendRows.map(r => r.label), values: rendRows.map(r => r.value) };

  /* auto-compute allocations */
  const computed = computeAllocationsFromHoldings(p.holdings);
  if (computed) {
    p.allocationByAsset   = computed.byAsset;
    p.allocationByGeo     = computed.byGeo;
    p.marketCapBreakdown  = computed.byMarketCap;
  }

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

/* ─── Rendements mensuels ──────────────────────────────────────── */
function renderRendementsAdmin() {
  const mr = state.portfolio.monthlyReturns || { labels: [], values: [] };
  const tbody = $('returnsAdminBody');
  if (!tbody) return;

  const rows = mr.labels.map((label, i) => ({ label, value: mr.values[i] ?? 0 }));

  tbody.innerHTML = rows.map((r, i) => {
    const parsed = parseDateStr(r.label);
    const { monthSel, yearSel } = monthYearOptions(parsed.month, parsed.year);
    return `
    <tr data-ri="${i}">
      <td>
        <div class="date-select-pair">
          <select class="r-month field-select-sm">${monthSel}</select>
          <select class="r-year field-select-sm" style="width:60px">${yearSel}</select>
        </div>
      </td>
      <td><input class="r-value field-input-sm" type="number" step="0.1" value="${r.value}" placeholder="0.0" style="width:70px" /></td>
      <td><button class="delete-row" data-ri="${i}">✕</button></td>
    </tr>`;
  }).join('');

  tbody.querySelectorAll('.delete-row').forEach(btn => {
    btn.addEventListener('click', () => {
      const rows = collectRendements();
      rows.splice(parseInt(btn.dataset.ri), 1);
      state.portfolio.monthlyReturns = { labels: rows.map(r => r.label), values: rows.map(r => r.value) };
      renderRendementsAdmin();
    });
  });
}

function collectRendements() {
  return Array.from($('returnsAdminBody').querySelectorAll('tr')).map(tr => ({
    label: `${tr.querySelector('.r-month').value} ${tr.querySelector('.r-year').value}`,
    value: parseFloat(tr.querySelector('.r-value').value) || 0,
  }));
}

$('addReturnBtn').addEventListener('click', () => {
  const rows = collectRendements();
  const now = new Date();
  const defaultLabel = `${MONTHS_FR[now.getMonth()]} ${now.getFullYear()}`;
  rows.push({ label: defaultLabel, value: 0 });
  state.portfolio.monthlyReturns = { labels: rows.map(r => r.label), values: rows.map(r => r.value) };
  renderRendementsAdmin();
  const lastRow = $('returnsAdminBody').lastElementChild;
  lastRow?.querySelector('.r-value')?.focus();
});

/* ─── Report file upload ───────────────────────────────────────── */
let rFilePending = null;
let rFileStored  = '';
let rFileStoredName = '';

$('rFileInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  rFilePending = file;
  $('rFileHint').textContent = file.name;
});

$('rFileRemoveBtn').addEventListener('click', () => {
  rFileStored = ''; rFileStoredName = ''; rFilePending = null;
  $('rFileExisting').style.display = 'none';
  $('rFileUploadArea').style.display = 'flex';
  $('rFileHint').textContent = 'Aucun fichier sélectionné';
  $('rFileInput').value = '';
});

/* ─── Reporting admin ──────────────────────────────────────────── */
function renderReportingAdmin() {
  const list = $('reportsList');
  if (!list) return;
  const reports = (state.portfolio.reports || []).slice().sort((a, b) => (b.id || 0) - (a.id || 0));
  if (!reports.length) {
    list.innerHTML = '<p class="mono" style="color:var(--muted);padding:20px 0">Aucun rapport. Créez-en un.</p>';
    return;
  }
  list.innerHTML = reports.map(r => `
    <div class="report-admin-row">
      <div class="report-admin-info">
        <span class="report-admin-period mono">${r.period || ''}</span>
        <span class="report-admin-title">${r.title || ''}</span>
        ${r.perf ? `<span class="mono ${r.perfPositive ? 'positive' : 'negative'}">${r.perf}</span>` : ''}
      </div>
      <div class="report-admin-actions">
        <button class="btn-ghost small report-edit-btn" data-rid="${r.id}">Modifier</button>
        <button class="btn-ghost small report-delete-btn" data-rid="${r.id}" style="color:var(--negative);border-color:var(--negative)">✕</button>
      </div>
    </div>`).join('');

  list.querySelectorAll('.report-edit-btn').forEach(btn => {
    btn.addEventListener('click', () => openReportForm(parseInt(btn.dataset.rid)));
  });
  list.querySelectorAll('.report-delete-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = parseInt(btn.dataset.rid);
      if (!confirm('Supprimer ce rapport ?')) return;
      state.portfolio.reports = (state.portfolio.reports || []).filter(r => r.id !== id);
      try {
        await ghCommit('data/portfolio.json', state.portfolio, 'Delete report');
        toast('Rapport supprimé.', 'success');
        renderReportingAdmin();
      } catch (err) {
        toast('Erreur GitHub : ' + err.message, 'error');
      }
    });
  });
}

function openReportForm(id) {
  state.editingReportId = id || null;
  $('reportFormTitle').textContent = id ? 'Modifier le rapport' : 'Nouveau rapport';
  const r = id ? (state.portfolio.reports || []).find(x => x.id === id) : null;
  { const p = parseQuarterStr(r?.period || ''); $('rPeriodQ').value = p.q; populateYearSelect($('rPeriodYear'), p.year); }
  $('rTitle').value       = r?.title       || '';
  $('rPerf').value        = r?.perf        || '';
  $('rPerfPos').checked   = r ? r.perfPositive !== false : true;
  $('rSummary').value     = r?.summary     || '';
  $('rCommentary').value  = r?.commentary  || '';
  $('rHighlights').value  = r?.highlights?.join('\n') || '';
  /* file state */
  rFilePending = null; $('rFileInput').value = '';
  rFileStored  = r?.fileUrl  || '';
  rFileStoredName = r?.fileName || '';
  if (rFileStored) {
    $('rFileExistingName').textContent = rFileStoredName || rFileStored.split('/').pop();
    $('rFileExisting').style.display = 'flex';
    $('rFileUploadArea').style.display = 'none';
  } else {
    $('rFileExisting').style.display = 'none';
    $('rFileUploadArea').style.display = 'flex';
    $('rFileHint').textContent = 'Aucun fichier sélectionné';
  }
  $('reportFormWrap').style.display = 'block';
}

$('addReportBtn').addEventListener('click', () => openReportForm(null));
$('cancelReportBtn').addEventListener('click', () => { $('reportFormWrap').style.display = 'none'; });

$('saveReportBtn').addEventListener('click', async () => {
  const period = `${$('rPeriodQ').value} ${$('rPeriodYear').value}`;
  const title  = $('rTitle').value.trim();
  if (!title) { toast('Titre requis', 'error'); return; }

  $('saveReportBtn').textContent = 'Publication…';
  $('saveReportBtn').disabled = true;

  /* upload pending file first */
  let fileUrl = rFileStored, fileName = rFileStoredName;
  if (rFilePending) {
    try {
      $('saveReportBtn').textContent = 'Upload fichier…';
      fileUrl  = await uploadToGitHub(rFilePending, 'assets/files', 'file');
      fileName = rFilePending.name;
      rFilePending = null;
    } catch (err) {
      toast('Erreur upload : ' + err.message, 'error');
      $('saveReportBtn').textContent = 'Sauvegarder & publier';
      $('saveReportBtn').disabled = false;
      return;
    }
  }

  const highlights = $('rHighlights').value.trim().split('\n').map(s => s.trim()).filter(Boolean);
  const report = {
    id:           state.editingReportId || (Math.max(0, ...(state.portfolio.reports || []).map(r => r.id || 0)) + 1),
    period,
    title,
    perf:         $('rPerf').value.trim(),
    perfPositive: $('rPerfPos').checked,
    summary:      $('rSummary').value.trim(),
    commentary:   $('rCommentary').value.trim(),
    highlights,
    fileUrl,
    fileName,
  };

  if (!state.portfolio.reports) state.portfolio.reports = [];
  if (state.editingReportId) {
    const idx = state.portfolio.reports.findIndex(r => r.id === state.editingReportId);
    state.portfolio.reports[idx] = report;
  } else {
    state.portfolio.reports.unshift(report);
  }

  $('saveReportBtn').textContent = 'Publication…';
  try {
    await ghCommit('data/portfolio.json', state.portfolio, `${state.editingReportId ? 'Update' : 'Add'} report: ${period}`);
    toast('Rapport publié ! Vercel déploie en ~30s.', 'success');
    $('reportFormWrap').style.display = 'none';
    renderReportingAdmin();
  } catch (err) {
    toast('Erreur GitHub : ' + err.message, 'error');
  } finally {
    $('saveReportBtn').textContent = 'Sauvegarder & publier';
    $('saveReportBtn').disabled = false;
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

document.querySelectorAll('.mode-btn').forEach(btn => btn.addEventListener('click', () => setAbMode(btn.dataset.mode)));
$('abChangePhoto').addEventListener('click', showAbUpload);
$('abImageUrl').addEventListener('blur', e => {
  const v = e.target.value.trim();
  if (v) { abStoredUrl = v; showAbRepos(v); }
});
$('abImageFile').addEventListener('change', e => handleAbFile(e.target.files[0]));

const abDropZone = $('abDropZone');
abDropZone.addEventListener('dragover', e => { e.preventDefault(); abDropZone.style.borderColor = 'var(--accent)'; });
abDropZone.addEventListener('dragleave', () => { abDropZone.style.borderColor = ''; });
abDropZone.addEventListener('drop', e => { e.preventDefault(); abDropZone.style.borderColor = ''; handleAbFile(e.dataTransfer.files[0]); });

const reposEl = $('abReposContainer');
function abDragStart(cx, cy) {
  abDragging = true;
  abDragStartX = cx; abDragStartY = cy;
  abDragStartPosX = abPosX; abDragStartPosY = abPosY;
}
function abDragMove(cx, cy) {
  if (!abDragging) return;
  const rect = reposEl.getBoundingClientRect();
  updateAbPos(abDragStartPosX - (cx - abDragStartX) / rect.width * 100, abDragStartPosY - (cy - abDragStartY) / rect.height * 100);
}
reposEl.addEventListener('mousedown', e => { abDragStart(e.clientX, e.clientY); e.preventDefault(); });
document.addEventListener('mousemove', e => abDragMove(e.clientX, e.clientY));
document.addEventListener('mouseup', () => { abDragging = false; });
reposEl.addEventListener('touchstart', e => { abDragStart(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
document.addEventListener('touchmove', e => { if (abDragging) { abDragMove(e.touches[0].clientX, e.touches[0].clientY); e.preventDefault(); } }, { passive: false });
document.addEventListener('touchend', () => { abDragging = false; });

async function loadAboutForm() {
  try {
    const r = await fetch('data/about.json?_=' + Date.now());
    const ab = await r.json();
    $('abName').value = ab.name || '';
    $('abRole').value = ab.role || '';
    $('abText').value = ab.text || '';
    $('abLinkedin').value = ab.linkedin || '';
    if (ab.mode) setAbMode(ab.mode);
    if (ab.posX !== undefined) abPosX = ab.posX;
    if (ab.posY !== undefined) abPosY = ab.posY;
    if (ab.photo) { abStoredUrl = ab.photo; showAbRepos(ab.photo); updateAbPos(abPosX, abPosY); }
  } catch { /* file may not exist yet */ }
}

$('saveAboutBtn').addEventListener('click', async () => {
  const photo = abStoredUrl || $('abImageUrl').value.trim();
  const about = { photo, mode: abMode, posX: Math.round(abPosX), posY: Math.round(abPosY), name: $('abName').value.trim(), role: $('abRole').value.trim(), text: $('abText').value.trim(), linkedin: $('abLinkedin').value.trim() };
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

  const priceKey = localStorage.getItem('price_api_key') || '';
  $('priceApiKey').value = priceKey ? '••••••••••••••••' : '';
  $('priceKeyStatus').textContent = priceKey ? '✓ Clé enregistrée' : '';
}

$('savePriceKeyBtn').addEventListener('click', () => {
  const val = $('priceApiKey').value.trim();
  if (!val || val.startsWith('•')) { toast('Collez une nouvelle clé', 'error'); return; }
  localStorage.setItem('price_api_key', val);
  $('priceApiKey').value = '••••••••••••••••';
  $('priceKeyStatus').textContent = '✓ Clé enregistrée';
  toast('Clé API enregistrée. Cliquez sur "Actualiser les prix".', 'success');
});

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
    localStorage.removeItem('admin_session');
    $('newPassword').value = '';
    $('confirmPassword').value = '';
    toast('Mot de passe modifié. Reconnectez-vous avec votre nouveau mot de passe.', 'success');
    setTimeout(() => location.reload(), 2500);
  } catch (err) {
    toast('Erreur GitHub : ' + err.message, 'error');
    $('changePasswordBtn').textContent = 'Changer le mot de passe';
    $('changePasswordBtn').disabled = false;
  }
});

/* ─── Boot ─────────────────────────────────────────────────────── */
checkAuth();
