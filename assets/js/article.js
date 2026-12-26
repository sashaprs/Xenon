/* ─── Page article ─────────────────────────────────────────────── */
/* simple markdown-ish parser */
function parseContent(text) {
  return text.split('\n\n').map(block => {
    block = block.trim();
    if (!block) return '';
    if (/^###/.test(block)) return `<h3>${block.replace(/^###\s?/, '')}</h3>`;
    if (/^##/.test(block)) return `<h2>${block.replace(/^##\s?/, '')}</h2>`;
    if (block.startsWith('> ')) {
      const inner = block.slice(2);
      const sep = inner.search(/ [*|] /);
      const quote = sep > -1 ? inner.slice(0, sep) : inner;
      const cite = sep > -1 ? inner.slice(sep + 3) : '';
      return `<div class="article-quote"><blockquote>${quote}</blockquote>${cite ? `<cite class="mono">${cite}</cite>` : ''}</div>`;
    }
    if (block.startsWith('[problem:')) {
      const text = block.slice(9).replace(/\]$/, '').trim();
      return `<div class="article-problem"><p class="article-problem-text">${text}</p></div>`;
    }
    if (block.startsWith('[image:')) {
      const inner = block.slice(7).replace(/\]$/, '');
      const sep = inner.search(/ [*|] /);
      const url = sep > -1 ? inner.slice(0, sep).trim() : inner.trim();
      const cap = sep > -1 ? inner.slice(sep + 3).trim() : '';
      return `<div class="article-image-full"><img src="${url}" alt="${cap}" referrerpolicy="no-referrer" crossorigin="anonymous" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" /><div class="article-image-error mono" style="display:none">${tr('Image non disponible', 'Image not available')} — <a href="${url}" target="_blank" rel="noopener" style="color:var(--accent)">${url.length > 60 ? url.slice(0,60)+'…' : url}</a></div><span class="article-image-caption mono">${cap}</span></div>`;
    }
    return `<p>${block.replace(/\n/g, '<br>')}</p>`;
  }).join('');
}

async function loadArticle() {
  const id = window.__articleId ?? parseInt(new URLSearchParams(location.search).get('id'));
  document.querySelectorAll('[data-lang-link]').forEach(l => { if (id) l.href = `${l.dataset.langLink}?id=${id}`; });
  const page = document.getElementById('articlePage');
  try {
    const [raw, t] = await Promise.all([fetch('data/articles.json').then(r => r.json()), loadTranslations()]);
    const articles = raw.map(a => localizeArticle(a, t));
    const article = articles.find(a => a.id === id);
    if (!article) { page.innerHTML = `<p class="mono" style="padding:120px 40px;color:var(--muted)">${tr('Article introuvable.', 'Article not found.')}</p>`; return; }

    document.title = `${article.title} — Xenon`;
    const related = articles.filter(a => a.id !== id).slice(0, 2);

    const posX = article.imagePosX !== undefined ? article.imagePosX : 50;
    const posY = article.imagePosY !== undefined ? article.imagePosY : 20;
    const lead = article.subtitle || article.excerpt;
    page.innerHTML = `
      <div class="doc" id="doc">
        <div class="doc-track" aria-hidden="true"><div class="doc-stage"><canvas id="docScene"></canvas><div class="story-pin" id="docPin"></div></div></div>
        <article class="doc-col"${article.untranslated ? ' lang="fr"' : ''}>
          <header class="doc-head" data-doc-hero>
            <div class="article-breadcrumb mono"><a href="${HOME_PAGE}#articles">← Articles</a></div>
            <div class="article-hero-meta">
              <span class="article-tag">${article.sector}</span>
              <span class="article-date mono">${article.date}</span>
            </div>
            <h1 class="article-hero-title">${article.title}</h1>
          </header>
          <div class="article-content-main" id="docBody">
            <p class="article-lead">${lead}</p>
            ${article.image ? `<div class="article-image-full${article.imageMode === 'portrait' ? ' doc-portrait' : ''}"><img src="${article.image}" alt="" style="object-position:${posX}% ${posY}%" referrerpolicy="no-referrer" crossorigin="anonymous" /></div>` : ''}
            ${parseContent(article.content)}
            ${article.sources && article.sources.length ? `
            <div class="article-sources">
              <span class="article-sources-label mono">Sources</span>
              <ol class="article-sources-list">
                ${article.sources.map(s => `<li>${s}</li>`).join('')}
              </ol>
            </div>` : ''}
          </div>
          ${related.length ? `
          <aside class="doc-related">
            <span class="sidebar-label mono">${tr('Articles liés', 'Related articles')}</span>
            ${related.map(r => `
              <a href="${ARTICLE_PAGE}?id=${r.id}" class="sidebar-related-link">
                <span class="sidebar-related-tag mono">${r.sector}</span>
                ${r.title}
              </a>`).join('')}
          </aside>` : ''}
        </article>
      </div>`;
    window._article = article;
    /* Passages français correspondants : ils servent à placer le globe (article3d.js) */
    if (EN && !article.untranslated) { const box = document.createElement('div'); box.innerHTML = parseContent(article.sourceContent).replace(/<img[^>]*>/g, ''); window._sourceBlocks = [...box.querySelectorAll(':scope > p, :scope > h2, :scope > h3')].map(e => e.textContent); }
    document.dispatchEvent(new Event('article:ready'));
  } catch(e) {
    page.innerHTML = `<p class="mono" style="padding:120px 40px;color:var(--muted)">${tr('Erreur de chargement.', 'Could not load the article.')}</p>`;
  }
}

const nav = document.getElementById('nav');
window.addEventListener('scroll', () => nav.classList.toggle('scrolled', window.scrollY > 20), { passive: true });

loadArticle();
