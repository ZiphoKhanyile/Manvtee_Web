/* =========================================
   adminPortfolio.js — Supabase connected
   ========================================= */

const INITIAL_SHOW = 6; // cards shown per category before "show more"

const db      = window.supabaseClient;
const storage = db.storage.from("portfolio");

/* ---- State ---- */
let allItems   = [];          // flat array from DB
let featured   = new Set();   // item IDs that are featured
let expanded   = new Set();   // category slugs currently expanded
let lightboxItems = [];       // images for lightbox
let lightboxIdx   = 0;

/* =========================================
   INIT
   ========================================= */
async function init() {
  await loadPortfolio();
  bindModal();
  bindLightbox();
}

/* =========================================
   LOAD FROM SUPABASE
   ========================================= */
async function loadPortfolio() {
  const grid = document.getElementById("portfolioGrid");
  grid.innerHTML = `<p class="loading-msg">Loading portfolio…</p>`;

  const { data, error } = await db
    .from("portfolio_items")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at",  { ascending: false });

  if (error) {
    grid.innerHTML = `<p class="error-msg">Failed to load portfolio: ${error.message}</p>`;
    return;
  }

  allItems = data || [];
  allItems.forEach(i => { if (i.featured) featured.add(i.id); });
  renderGrid();
}

/* =========================================
   RENDER GRID — grouped by category
   ========================================= */
function renderGrid() {
  const grid = document.getElementById("portfolioGrid");
  grid.innerHTML = "";

  if (allItems.length === 0) {
    grid.innerHTML = `<p class="empty-msg">No portfolio items yet. Click <strong>Add Photo</strong> to get started.</p>`;
    return;
  }

  // Group
  const groups = {};
  allItems.forEach(item => {
    const cat = item.category;
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(item);
  });

  Object.entries(groups).forEach(([cat, items]) => {
    const isExpanded = expanded.has(cat);
    const visible    = isExpanded ? items : items.slice(0, INITIAL_SHOW);
    const remaining  = items.length - INITIAL_SHOW;

    /* Category section wrapper */
    const section = document.createElement("div");
    section.className = "portfolio-section";
    section.dataset.category = cat;

    /* Category heading */
    section.innerHTML = `
      <div class="category-header">
        <h2 class="category-title">${capitalise(cat)}</h2>
        <span class="category-count">${items.length} photo${items.length !== 1 ? "s" : ""}</span>
      </div>
      <div class="category-grid" id="grid-${cat}"></div>
      ${remaining > 0 && !isExpanded
        ? `<button class="show-more-btn" data-cat="${cat}">
             Show ${remaining} more
             <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
           </button>`
        : ""}
      ${isExpanded && items.length > INITIAL_SHOW
        ? `<button class="show-less-btn" data-cat="${cat}">
             Show less
             <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"/></svg>
           </button>`
        : ""}
    `;

    grid.appendChild(section);

    const catGrid = document.getElementById(`grid-${cat}`);

    visible.forEach((item, idx) => {
      const globalIdx = allItems.indexOf(item);
      const isFeat    = featured.has(item.id);
      const imgSrc    = item.public_url || item.storage_path;

      const card = document.createElement("div");
      card.className = "portfolio-card";
      card.innerHTML = `
        <div class="portfolio-actions">
          <button class="action-btn feature-btn ${isFeat ? "active" : ""}" data-id="${item.id}" title="${isFeat ? "Unfeature" : "Feature"}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="${isFeat ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2">
              <polygon points="12 2 15 9 22 9 17 14 19 21 12 17 5 21 7 14 2 9 9 9 12 2"/>
            </svg>
          </button>
          <button class="action-btn delete-btn" data-id="${item.id}" data-path="${item.storage_path}" title="Delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14H6L5 6"/>
              <path d="M10 11v6"/><path d="M14 11v6"/>
              <path d="M9 6V4h6v2"/>
            </svg>
          </button>
        </div>
        <img src="${imgSrc}" class="portfolio-image" loading="lazy"
             data-lightbox-cat="${cat}" data-lightbox-idx="${idx}" />
        <div class="portfolio-info">
          <h3 class="portfolio-title">${escHtml(item.title)}</h3>
          <p class="portfolio-category">${capitalise(item.category)}${isFeat ? ' <span class="feat-badge">★ Featured</span>' : ""}</p>
        </div>
      `;

      /* Lightbox click */
      card.querySelector(".portfolio-image").addEventListener("click", () => {
        openLightbox(cat, idx);
      });

      /* Feature toggle */
      card.querySelector(".feature-btn").addEventListener("click", () => toggleFeature(item.id));

      /* Delete */
      card.querySelector(".delete-btn").addEventListener("click", () => deleteItem(item.id, item.storage_path));

      catGrid.appendChild(card);
    });

    /* Show more / less */
    section.querySelector(".show-more-btn")?.addEventListener("click", (e) => {
      expanded.add(cat);
      renderGrid();
    });
    section.querySelector(".show-less-btn")?.addEventListener("click", (e) => {
      expanded.delete(cat);
      renderGrid();
    });
  });
}

/* =========================================
   LIGHTBOX
   ========================================= */
function openLightbox(cat, idx) {
  const catItems = allItems.filter(i => i.category === cat);
  const isExpanded = expanded.has(cat);
  lightboxItems = isExpanded ? catItems : catItems.slice(0, INITIAL_SHOW);
  lightboxIdx   = idx;
  showLightboxSlide();
  document.getElementById("lightbox").classList.add("active");
}

function showLightboxSlide() {
  const item = lightboxItems[lightboxIdx];
  const imgSrc = item.public_url || item.storage_path;
  document.getElementById("lbImage").src   = imgSrc;
  document.getElementById("lbTitle").textContent    = item.title;
  document.getElementById("lbCategory").textContent = capitalise(item.category);
  document.getElementById("lbCounter").textContent  = `${lightboxIdx + 1} / ${lightboxItems.length}`;
  document.getElementById("lbPrev").style.display = lightboxIdx > 0 ? "flex" : "none";
  document.getElementById("lbNext").style.display = lightboxIdx < lightboxItems.length - 1 ? "flex" : "none";
}

function bindLightbox() {
  const lb = document.getElementById("lightbox");
  document.getElementById("lbClose").addEventListener("click", () => lb.classList.remove("active"));
  lb.addEventListener("click", (e) => { if (e.target === lb) lb.classList.remove("active"); });
  document.getElementById("lbPrev").addEventListener("click", () => { if (lightboxIdx > 0) { lightboxIdx--; showLightboxSlide(); } });
  document.getElementById("lbNext").addEventListener("click", () => { if (lightboxIdx < lightboxItems.length - 1) { lightboxIdx++; showLightboxSlide(); } });
  document.addEventListener("keydown", (e) => {
    if (!lb.classList.contains("active")) return;
    if (e.key === "ArrowLeft")  document.getElementById("lbPrev").click();
    if (e.key === "ArrowRight") document.getElementById("lbNext").click();
    if (e.key === "Escape")     lb.classList.remove("active");
  });
}

/* =========================================
   FEATURE TOGGLE
   ========================================= */
async function toggleFeature(id) {
  const isFeat = featured.has(id);
  const { error } = await db
    .from("portfolio_items")
    .update({ featured: !isFeat })
    .eq("id", id);

  if (error) { showToast("Failed to update: " + error.message, "error"); return; }

  isFeat ? featured.delete(id) : featured.add(id);
  const item = allItems.find(i => i.id === id);
  if (item) item.featured = !isFeat;
  renderGrid();
}

/* =========================================
   DELETE
   ========================================= */
async function deleteItem(id, storagePath) {
  if (!confirm("Delete this photo from the portfolio?")) return;

  /* Remove from storage */
  if (storagePath) {
    await storage.remove([storagePath]);
  }

  const { error } = await db.from("portfolio_items").delete().eq("id", id);
  if (error) { showToast("Delete failed: " + error.message, "error"); return; }

  allItems   = allItems.filter(i => i.id !== id);
  featured.delete(id);
  showToast("Photo deleted.");
  renderGrid();
}

/* =========================================
   MODAL — ADD PHOTO
   ========================================= */
function bindModal() {
  const modal        = document.getElementById("portfolioModal");
  const openBtn      = document.getElementById("openModalBtn");
  const closeBtn     = document.getElementById("closeModalBtn");
  const form         = document.getElementById("portfolioForm");
  const toggleSwitch = document.getElementById("toggleSwitch");
  const fileInput    = document.getElementById("fileInput");
  const preview      = document.getElementById("imagePreview");

  openBtn.addEventListener("click",  () => modal.classList.add("active"));
  closeBtn.addEventListener("click", () => closeModal(modal, form, toggleSwitch));
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(modal, form, toggleSwitch); });
  toggleSwitch.addEventListener("click", () => toggleSwitch.classList.toggle("active"));

  /* Image preview */
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) { preview.style.display = "none"; return; }
    preview.src = URL.createObjectURL(file);
    preview.style.display = "block";
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    await handleAddPhoto(form, toggleSwitch, modal);
  });
}

function closeModal(modal, form, toggle) {
  modal.classList.remove("active");
  form.reset();
  toggle.classList.remove("active");
  const preview = document.getElementById("imagePreview");
  preview.style.display = "none";
}

async function handleAddPhoto(form, toggleSwitch, modal) {
  const titleInput = document.getElementById("titleInput");
  const catSelect  = document.getElementById("catSelect");
  const fileInput  = document.getElementById("fileInput");
  const submitBtn  = form.querySelector(".submit-btn");

  const title    = titleInput.value.trim();
  const category = catSelect.value;
  const file     = fileInput.files[0];
  const isFeat   = toggleSwitch.classList.contains("active");

  if (!file) { showToast("Please select an image.", "error"); return; }

  submitBtn.disabled    = true;
  submitBtn.textContent = "Uploading…";

  /* 1. Upload to Supabase Storage */
  const ext       = file.name.split(".").pop();
  const fileName  = `${category}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
  const { data: uploadData, error: uploadErr } = await storage.upload(fileName, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type
  });

  if (uploadErr) {
    showToast("Upload failed: " + uploadErr.message, "error");
    submitBtn.disabled    = false;
    submitBtn.textContent = "Add to Portfolio";
    return;
  }

  /* 2. Get public URL */
  const { data: urlData } = storage.getPublicUrl(fileName);
  const publicUrl = urlData?.publicUrl || "";

  /* 3. Insert DB row */
  const { data: row, error: dbErr } = await db
    .from("portfolio_items")
    .insert({
      title,
      category,
      storage_path: fileName,
      public_url:   publicUrl,
      featured:     isFeat,
      sort_order:   allItems.length
    })
    .select()
    .single();

  if (dbErr) {
    showToast("DB error: " + dbErr.message, "error");
    submitBtn.disabled    = false;
    submitBtn.textContent = "Add to Portfolio";
    return;
  }

  allItems.push(row);
  if (isFeat) featured.add(row.id);

  showToast("Photo added to portfolio!");
  closeModal(modal, form, toggleSwitch);
  submitBtn.disabled    = false;
  submitBtn.textContent = "Add to Portfolio";
  renderGrid();
}

/* =========================================
   TOAST
   ========================================= */
function showToast(msg, type = "success") {
  let t = document.getElementById("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    document.body.appendChild(t);
  }
  t.textContent  = msg;
  t.className    = `toast toast-${type} show`;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove("show"), 3000);
}

/* =========================================
   UTILS
   ========================================= */
function capitalise(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}
function escHtml(s) {
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

/* ---- GO ---- */
init();