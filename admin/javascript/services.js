/* =============================================
   services.js  —  Public services page (dynamic)
   Fetches active services from Supabase and
   renders them as cards, replacing the static HTML.
   ============================================= */

/* ---- Navbar scroll + mobile menu (unchanged from home.js) ---- */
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

/* ---- Helpers ---- */
function formatPrice(p) {
  if (p == null) return '';
  return 'R' + Number(p).toLocaleString('en-ZA');
}
function formatDuration(h) {
  if (!h) return '';
  return h % 1 === 0 ? `${h}h session` : `${h}h session`;
}

/* ---- Build a card from a DB row ---- */
function buildCard(svc) {
  const cat     = svc.category ? svc.category.toUpperCase() : '';
  const features = Array.isArray(svc.features) ? svc.features : [];

  const featuresHTML = features.length
    ? features.map(f => `<li>${f}</li>`).join('')
    : '';

  const durationHTML = svc.duration_h
    ? `<div class="card-duration">
         <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
           <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
         </svg>
         ${formatDuration(svc.duration_h)}
       </div>` : '';

  const priceHTML = svc.price != null
    ? `<span class="card-price">${formatPrice(svc.price)}</span>` : '';

  return `
    <div class="service-card">
      <p class="card-eyebrow">${cat}</p>
      <h3 class="card-title">${svc.name}</h3>
      ${svc.description ? `<p class="card-desc">${svc.description}</p>` : ''}
      ${durationHTML}
      ${featuresHTML ? `<ul class="card-features">${featuresHTML}</ul>` : ''}
      <div class="card-footer">
        ${priceHTML}
        <a href="book.html" class="card-book">BOOK NOW &rarr;</a>
      </div>
    </div>`;
}

/* ---- Render skeleton loaders while fetching ---- */
function renderSkeletons(grid, count = 6) {
  grid.innerHTML = Array(count).fill(0).map(() => `
    <div class="service-card" style="opacity:.4;pointer-events:none;">
      <p class="card-eyebrow" style="background:rgba(255,255,255,.1);width:60px;height:10px;border-radius:4px;">&nbsp;</p>
      <h3 class="card-title" style="background:rgba(255,255,255,.1);width:160px;height:18px;border-radius:4px;margin:12px 0 8px;">&nbsp;</h3>
      <p class="card-desc" style="background:rgba(255,255,255,.06);width:100%;height:40px;border-radius:4px;">&nbsp;</p>
    </div>`).join('');
}

/* ---- Fetch & render ---- */
async function loadPublicServices() {
  const grid = document.getElementById('servicesGrid');
  if (!grid) return;

  renderSkeletons(grid);

  try {
    const { data, error } = await window.supabaseClient
      .from('services')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: true });

    if (error) throw error;

    if (!data || data.length === 0) {
      grid.innerHTML = `
        <p style="grid-column:1/-1;text-align:center;opacity:.5;padding:60px 0;font-size:15px;">
          No services available at the moment. Check back soon.
        </p>`;
      return;
    }

    grid.innerHTML = data.map(buildCard).join('');

    /* Scroll reveal */
    const cards = grid.querySelectorAll('.service-card');
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry, i) => {
        if (entry.isIntersecting) {
          setTimeout(() => entry.target.classList.add('visible'), i * 80);
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

    cards.forEach(card => { card.classList.add('reveal'); obs.observe(card); });

  } catch (err) {
    console.error('Failed to load services:', err);
    grid.innerHTML = `
      <p style="grid-column:1/-1;text-align:center;opacity:.5;padding:60px 0;">
        Could not load services. Please try again later.
      </p>`;
  }
}

loadPublicServices();