/* =============================================
   ManVtee Pictures — homeFeatured.js
   Loads featured portfolio items from Supabase
   and renders them in the home page grid
   ============================================= */

(async function () {
  const db   = window.supabaseClient;
  const grid = document.getElementById('featuredGrid');

  /* ---- Fetch items marked as featured ---- */
  const { data, error } = await db
    .from('portfolio_items')
    .select('id, title, category, public_url, storage_path')
    .eq('featured', true)
    .order('sort_order', { ascending: true })
    .limit(6);

  if (error || !data || data.length === 0) {
    /* Fallback: just show first 6 items if none are featured */
    const { data: fallback } = await db
      .from('portfolio_items')
      .select('id, title, category, public_url, storage_path')
      .order('created_at', { ascending: false })
      .limit(6);

    render(fallback || []);
    return;
  }

  render(data);

function render(items) {
    if (items.length === 0) {
      grid.innerHTML = '<p style="color:rgba(255,255,255,0.3);text-align:center;padding:40px;">No portfolio items yet.</p>';
      return;
    }

    /* ---- Set hero background from first featured image ---- */
    const heroBg  = document.querySelector('.hero-bg');
    const heroImg = items[0].public_url || items[0].storage_path || '';
    if (heroBg && heroImg) {
      heroBg.style.backgroundImage    = `url('${heroImg}')`;
      heroBg.style.backgroundSize     = 'cover';
      heroBg.style.backgroundPosition = 'center';
      heroBg.style.backgroundRepeat   = 'no-repeat';
    }

    /* ---- Render featured grid ---- */
    grid.innerHTML = items.map(item => {
      const imgSrc = item.public_url || item.storage_path || '';
      const title  = item.title    || '';
      const cat    = item.category ? item.category.toUpperCase() : '';

      return `
        <div class="grid-item tall">
          <img src="${imgSrc}" alt="${title}" loading="lazy" />
          <div class="grid-hover">
            <p class="grid-title">${title}</p>
            <p class="grid-cat">${cat}</p>
          </div>
        </div>`;
    }).join('');

    grid.innerHTML = items.map(item => {
      const imgSrc = item.public_url || item.storage_path || '';
      const title  = item.title    || '';
      const cat    = item.category ? item.category.toUpperCase() : '';

      return `
        <div class="grid-item tall">
          <img src="${imgSrc}" alt="${title}" loading="lazy" />
          <div class="grid-hover">
            <p class="grid-title">${title}</p>
            <p class="grid-cat">${cat}</p>
          </div>
        </div>`;
    }).join('');
  }
})();