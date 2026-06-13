/* =========================================
   adminServices.js  —  Supabase-powered
   ========================================= */

const db = window.supabaseClient;

/* ---- DOM Refs ---- */
const servicesList    = document.getElementById("servicesList");
const servicesSubtitle = document.getElementById("servicesSubtitle");
const modal           = document.getElementById("serviceModal");
const openModalBtn    = document.getElementById("openModalBtn");
const closeModalBtn   = document.getElementById("closeModalBtn");
const serviceForm     = document.getElementById("serviceForm");
const modalTitle      = document.getElementById("modalTitle");
const submitBtn       = document.getElementById("submitBtn");
const activeToggle    = document.getElementById("activeToggle");
const editIndexInput  = document.getElementById("editIndex");

/* ---- State ---- */
let services = [];
let editingId = null;   // UUID of the record being edited

/* ---- Helpers ---- */
function formatDuration(h) {
  if (!h && h !== 0) return "";
  return h % 1 === 0 ? `${h}h` : `${h}h`;
}
function formatPrice(p) {
  if (p == null) return "";
  return "R" + Number(p).toLocaleString("en-ZA");
}
function showToast(msg, ok = true) {
  let t = document.getElementById("svcToast");
  if (!t) {
    t = document.createElement("div");
    t.id = "svcToast";
    t.style.cssText = `
      position:fixed;bottom:28px;right:28px;z-index:9999;
      padding:12px 20px;border-radius:8px;font-size:13px;font-weight:500;
      font-family:var(--font-body);letter-spacing:.02em;
      transition:opacity .3s;opacity:0;pointer-events:none;
    `;
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.background = ok ? "var(--gold)" : "#c0392b";
  t.style.color = ok ? "#111" : "#fff";
  t.style.opacity = "1";
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.style.opacity = "0"; }, 3000);
}

/* ---- Subtitle ---- */
function updateSubtitle() {
  const active = services.filter(s => s.is_active).length;
  servicesSubtitle.textContent = `${active} active · ${services.length} total`;
}

/* ---- Render ---- */
function renderServices() {
  servicesList.innerHTML = "";

  if (services.length === 0) {
    servicesList.innerHTML = `
      <div class="services-empty">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
        </svg>
        No services yet. Click <strong>+ Add Service</strong> to create one.
      </div>`;
    updateSubtitle();
    return;
  }

  services.forEach((service) => {
    const row = document.createElement("div");
    row.className = "service-row";

    const thumbHTML = service.cover_url
      ? `<img src="${service.cover_url}" class="service-thumb" alt="${service.name}" />`
      : `<div class="service-thumb-placeholder">
           <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
             <rect x="3" y="3" width="18" height="18" rx="2"/>
             <circle cx="8.5" cy="8.5" r="1.5"/>
             <polyline points="21 15 16 10 5 21"/>
           </svg>
         </div>`;

    const descHTML = service.description
      ? `<p class="service-desc">${service.description}</p>` : "";

    const priceHTML = service.price != null
      ? `<span class="service-meta-item">
           <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
           ${formatPrice(service.price)}
         </span>` : "";

    const durHTML = service.duration_h
      ? `<span class="service-meta-item">
           <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
           ${formatDuration(service.duration_h)}
         </span>` : "";

    const cat = service.category ? (service.category.charAt(0).toUpperCase() + service.category.slice(1)) : "";

    row.innerHTML = `
      ${thumbHTML}
      <div class="service-info">
        <div class="service-info-top">
          <span class="service-name">${service.name}</span>
          <span class="category-badge ${service.category}">${cat}</span>
        </div>
        ${descHTML}
        <div class="service-meta">${priceHTML}${durHTML}</div>
      </div>
      <div class="service-active-wrap">
        <span class="service-active-label">Active</span>
        <div class="toggle-switch ${service.is_active ? "active" : ""}" data-id="${service.id}"></div>
      </div>
      <div class="service-actions">
        <button class="row-action-btn edit-btn" data-id="${service.id}" title="Edit">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
          </svg>
        </button>
        <button class="row-action-btn delete-btn" data-id="${service.id}" title="Delete">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14H6L5 6"/>
            <path d="M10 11v6"/><path d="M14 11v6"/>
            <path d="M9 6V4h6v2"/>
          </svg>
        </button>
      </div>
    `;
    servicesList.appendChild(row);
  });

  /* Active toggle listeners */
  servicesList.querySelectorAll(".toggle-switch[data-id]").forEach(toggle => {
    toggle.addEventListener("click", async () => {
      const id = toggle.dataset.id;
      const svc = services.find(s => s.id === id);
      if (!svc) return;
      const newVal = !svc.is_active;
      const { error } = await db.from("services").update({ is_active: newVal }).eq("id", id);
      if (error) { showToast("Failed to update status", false); return; }
      svc.is_active = newVal;
      toggle.classList.toggle("active", newVal);
      updateSubtitle();
      showToast(newVal ? "Service activated" : "Service deactivated");
    });
  });

  /* Edit buttons */
  servicesList.querySelectorAll(".edit-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const svc = services.find(s => s.id === btn.dataset.id);
      if (svc) openEditModal(svc);
    });
  });

  /* Delete buttons */
  servicesList.querySelectorAll(".delete-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const svc = services.find(s => s.id === btn.dataset.id);
      if (!svc) return;
      if (!confirm(`Delete "${svc.name}"? This cannot be undone.`)) return;
      const { error } = await db.from("services").delete().eq("id", svc.id);
      if (error) { showToast("Delete failed", false); return; }
      showToast("Service deleted");
      await loadServices();
    });
  });

  updateSubtitle();
}

/* ---- Load from DB ---- */
async function loadServices() {
  servicesList.innerHTML = `<div class="services-empty" style="opacity:.5">Loading…</div>`;
  const { data, error } = await db
    .from("services")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    servicesList.innerHTML = `<div class="services-empty">Failed to load services.</div>`;
    console.error(error);
    return;
  }
  services = data || [];
  renderServices();
}

/* ---- Upload cover image to Supabase Storage ---- */
async function uploadCover(file) {
  const ext  = file.name.split(".").pop();
  const path = `services/${Date.now()}.${ext}`;
  const { error } = await db.storage.from("covers").upload(path, file, { upsert: true });
  if (error) throw error;
  const { data } = db.storage.from("covers").getPublicUrl(path);
  return data.publicUrl;
}

/* ---- Open Create Modal ---- */
function openCreateModal() {
  modalTitle.textContent = "New Service";
  submitBtn.textContent  = "Create Service";
  editingId              = null;
  editIndexInput.value   = -1;
  serviceForm.reset();
  activeToggle.classList.add("active");
  modal.classList.add("active");
}

/* ---- Open Edit Modal ---- */
function openEditModal(svc) {
  modalTitle.textContent = "Edit Service";
  submitBtn.textContent  = "Save Changes";
  editingId              = svc.id;
  editIndexInput.value   = svc.id;

  document.getElementById("serviceTitle").value       = svc.name        || "";
  document.getElementById("serviceCategory").value    = svc.category    || "wedding";
  document.getElementById("servicePrice").value       = svc.price       ?? "";
  document.getElementById("serviceDuration").value    = svc.duration_h  ?? "";
  document.getElementById("serviceDescription").value = svc.description || "";

  const features = Array.isArray(svc.features) ? svc.features : [];
  document.getElementById("serviceIncludes").value = features.join(", ");

  activeToggle.classList.toggle("active", !!svc.is_active);
  modal.classList.add("active");
}

/* ---- Close Modal ---- */
function closeModal() {
  modal.classList.remove("active");
  serviceForm.reset();
  activeToggle.classList.add("active");
  editingId = null;
  editIndexInput.value = -1;
}

/* ---- Active Toggle (modal) ---- */
activeToggle.addEventListener("click", () => activeToggle.classList.toggle("active"));

/* ---- Modal Open / Close ---- */
openModalBtn.addEventListener("click", openCreateModal);
closeModalBtn.addEventListener("click", closeModal);
modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modal.classList.contains("active")) closeModal();
});

/* ---- Form Submit ---- */
serviceForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const title = document.getElementById("serviceTitle").value.trim();
  if (!title) { document.getElementById("serviceTitle").focus(); return; }

  submitBtn.textContent = "Saving…";
  submitBtn.disabled    = true;

  try {
    const includesRaw = document.getElementById("serviceIncludes").value.trim();
    const features    = includesRaw
      ? includesRaw.split(",").map(s => s.trim()).filter(Boolean)
      : [];

    const catRaw = document.getElementById("serviceCategory").value;
    // Normalise to lowercase to match DB CHECK constraint
    const category = catRaw.toLowerCase();

    let cover_url = editingId
      ? (services.find(s => s.id === editingId)?.cover_url || null)
      : null;

    const fileInput = document.getElementById("serviceCover");
    if (fileInput.files && fileInput.files[0]) {
      try {
        cover_url = await uploadCover(fileInput.files[0]);
      } catch (upErr) {
        console.warn("Cover upload failed, continuing without image:", upErr);
      }
    }

    const payload = {
      name:        title,
      category,
      price:       parseFloat(document.getElementById("servicePrice").value)    || null,
      duration_h:  parseFloat(document.getElementById("serviceDuration").value) || null,
      description: document.getElementById("serviceDescription").value.trim(),
      features,
      cover_url,
      is_active:   activeToggle.classList.contains("active"),
    };

    let error;
    if (editingId) {
      ({ error } = await db.from("services").update(payload).eq("id", editingId));
    } else {
      ({ error } = await db.from("services").insert(payload));
    }

    if (error) throw error;

    showToast(editingId ? "Service updated ✓" : "Service created ✓");
    closeModal();
    await loadServices();

  } catch (err) {
    console.error(err);
    showToast("Save failed — check console", false);
  } finally {
    submitBtn.textContent = editingId ? "Save Changes" : "Create Service";
    submitBtn.disabled    = false;
  }
});

/* ---- Init ---- */
loadServices();