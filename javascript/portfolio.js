/* =============================================
   portfolio.js  —  Public portfolio page
   Fetches from Supabase portfolio_items table,
   mirrors exactly what the admin has published.
   ============================================= */

/* ---- Navbar / mobile menu ---- */
const navbar = document.getElementById('navbar');
if (navbar) {
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 30);
  });
}
const hamburger  = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobileMenu');
if (hamburger && mobileMenu) {
  hamburger.addEventListener('click', () => {
    hamburger.classList.toggle('open');
    mobileMenu.classList.toggle('show');
    document.body.style.overflow = mobileMenu.classList.contains('show') ? 'hidden' : '';
  });
}
function closeMobile() {
  if (!hamburger || !mobileMenu) return;
  hamburger.classList.remove('open');
  mobileMenu.classList.remove('show');
  document.body.style.overflow = '';
}
document.addEventListener('click', (e) => {
  if (mobileMenu && mobileMenu.classList.contains('show') &&
      !mobileMenu.contains(e.target) && !hamburger.contains(e.target)) {
    closeMobile();
  }
});

/* ---- State ---- */
let allItems        = [];
let currentFilter   = 'all';
let lightboxItems   = [];
let lightboxIdx     = 0;

/* ---- Helpers ---- */
function cap(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}
function escHtml(s) {
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ---- Build filter bar dynamically from DB categories ---- */
function buildFilterBar(items) {
  const bar = document.getElementById('filterBar');
  if (!bar) return;

  const cats = ['all', ...new Set(items.map(i => i.category).filter(Boolean))];
  bar.innerHTML = cats.map(c => `
    <button class="filter-btn ${c === 'all' ? 'active' : ''}" data-filter="${c}">
      ${c === 'all' ? 'ALL' : c.toUpperCase()}
    </button>`).join('');

  bar.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter;
      bar.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderGrid();
    });
  });
}

/* ---- Render masonry grid ---- */
function renderGrid() {
  const grid = document.getElementById('portfolioGrid');
  if (!grid) return;

  const visible = currentFilter === 'all'
    ? allItems
    : allItems.filter(i => i.category === currentFilter);

  if (visible.length === 0) {
    grid.innerHTML = `
      <p style="text-align:center;opacity:.4;padding:60px 0;font-size:15px;grid-column:1/-1;">
        No photos in this category yet.
      </p>`;
    return;
  }

  grid.innerHTML = visible.map((item, idx) => {
    const src = item.public_url || item.storage_path || '';
    return `
      <div class="pf-item show" data-category="${item.category}" data-idx="${idx}">
        <img src="${src}" alt="${escHtml(item.title)}" loading="lazy" />
        <div class="pf-hover">
          <p class="pf-title">${escHtml(item.title)}</p>
          <p class="pf-cat">${item.category ? item.category.toUpperCase() : ''}</p>
        </div>
      </div>`;
  }).join('');

  /* Lightbox click */
  grid.querySelectorAll('.pf-item').forEach((el, idx) => {
    el.addEventListener('click', () => openLightbox(visible, idx));
  });

  /* Scroll reveal */
  const obs = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        obs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.06, rootMargin: '0px 0px -30px 0px' });

  grid.querySelectorAll('.pf-item').forEach(el => {
    el.classList.add('reveal');
    obs.observe(el);
  });
}

/* ---- Lightbox ---- */
function openLightbox(items, idx) {
  lightboxItems = items;
  lightboxIdx   = idx;
  showSlide();
  document.getElementById('lightbox').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function showSlide() {
  const item = lightboxItems[lightboxIdx];
  const src  = item.public_url || item.storage_path || '';
  document.getElementById('lbImage').src              = src;
  document.getElementById('lbTitle').textContent      = item.title || '';
  document.getElementById('lbCategory').textContent   = cap(item.category || '');
  document.getElementById('lbCounter').textContent    = `${lightboxIdx + 1} / ${lightboxItems.length}`;
  document.getElementById('lbPrev').style.display     = lightboxIdx > 0 ? 'flex' : 'none';
  document.getElementById('lbNext').style.display     = lightboxIdx < lightboxItems.length - 1 ? 'flex' : 'none';
}

function closeLightbox() {
  document.getElementById('lightbox').classList.remove('active');
  document.body.style.overflow = '';
}

function bindLightbox() {
  document.getElementById('lbClose').addEventListener('click', closeLightbox);
  document.getElementById('lightbox').addEventListener('click', (e) => {
    if (e.target === document.getElementById('lightbox')) closeLightbox();
  });
  document.getElementById('lbPrev').addEventListener('click', () => {
    if (lightboxIdx > 0) { lightboxIdx--; showSlide(); }
  });
  document.getElementById('lbNext').addEventListener('click', () => {
    if (lightboxIdx < lightboxItems.length - 1) { lightboxIdx++; showSlide(); }
  });
  document.addEventListener('keydown', (e) => {
    const lb = document.getElementById('lightbox');
    if (!lb.classList.contains('active')) return;
    if (e.key === 'ArrowLeft')  document.getElementById('lbPrev').click();
    if (e.key === 'ArrowRight') document.getElementById('lbNext').click();
    if (e.key === 'Escape')     closeLightbox();
  });
}

/* ---- Skeleton loaders ---- */
function renderSkeletons(grid) {
  grid.innerHTML = Array(9).fill(0).map(() => `
    <div class="pf-item" style="background:rgba(255,255,255,.05);min-height:220px;animation:pfPulse 1.4s ease-in-out infinite;"></div>
  `).join('');
}

/* ---- Load from Supabase ---- */
async function loadPortfolio() {
  const grid = document.getElementById('portfolioGrid');
  if (!grid) return;
  renderSkeletons(grid);

  try {
    const { data, error } = await window.supabaseClient
      .from('portfolio_items')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at',  { ascending: false });

    if (error) throw error;

    allItems = data || [];
    buildFilterBar(allItems);
    renderGrid();

  } catch (err) {
    console.error('Portfolio load error:', err);
    grid.innerHTML = `
      <p style="text-align:center;opacity:.4;padding:60px 0;grid-column:1/-1;">
        Could not load portfolio. Please try again later.
      </p>`;
  }
}

/* ---- Init ---- */
bindLightbox();
loadPortfolio();