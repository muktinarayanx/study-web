/* ===== Country Detail Page — Toggle + Add Features ===== */
(function () {
  "use strict";

  // ── Stars ──
  const starsEl = document.getElementById("stars");
  if (starsEl) {
    for (let i = 0; i < 80; i++) {
      const s = document.createElement("div");
      const sz = Math.random() * 2.5 + 1;
      Object.assign(s.style, {
        position: "absolute", width: sz + "px", height: sz + "px",
        background: "#fff", borderRadius: "50%",
        top: Math.random() * 100 + "%", left: Math.random() * 100 + "%",
        opacity: Math.random() * 0.5 + 0.1,
        animation: `twinkle ${Math.random() * 4 + 3}s ease-in-out infinite ${Math.random() * 4}s`
      });
      starsEl.appendChild(s);
    }
    const st = document.createElement("style");
    st.textContent = `@keyframes twinkle{0%,100%{opacity:0.2}50%{opacity:0.7}}`;
    document.head.appendChild(st);
  }

  // ── URL params ──
  const params = new URLSearchParams(window.location.search);
  const countryName = params.get("country");
  const continentName = params.get("continent");
  if (!countryName) { window.location.href = "index.html"; return; }

  // ── Find continent & country ──
  let continentData = null, countryEntry = null;
  for (const c of CONTINENTS_DATA) {
    if (continentName && c.name === continentName) {
      continentData = c;
      countryEntry = c.countries.find(co => co.name === countryName);
      break;
    }
    const f = c.countries.find(co => co.name === countryName);
    if (f) { continentData = c; countryEntry = f; break; }
  }
  if (!countryEntry) { window.location.href = "index.html"; return; }

  // ── Page meta ──
  document.getElementById("pageTitle").textContent = `${countryName} — WorldAtlas`;
  document.getElementById("breadcrumb").innerHTML =
    `<a href="index.html">Home</a><span class="sep">›</span>` +
    `<a href="index.html#continents">${continentData.name}</a><span class="sep">›</span>` +
    `<span>${countryName}</span>`;
  document.getElementById("countryTitle").textContent = countryName;
  document.getElementById("countryMeta").innerHTML =
    `<div class="meta-item">${continentData.emoji} ${continentData.name}</div>` +
    `<div class="meta-item">🏛️ Capital: <strong>${countryEntry.capital}</strong></div>`;

  // ── Feature config ──
  const FEATURES = [
    { key: "places",     label: "Important Places", icon: "📍", color: "#ef4444" },
    { key: "mountains",  label: "Mountains",        icon: "⛰️", color: "#8b5cf6" },
    { key: "rivers",     label: "Rivers",           icon: "🏞️", color: "#3b82f6" },
    { key: "lakes",      label: "Lakes",            icon: "💧", color: "#06b6d4" },
    { key: "plateaus",   label: "Plateaus",         icon: "🏔️", color: "#f59e0b" },
    { key: "deserts",    label: "Deserts",          icon: "🏜️", color: "#eab308" },
    { key: "grasslands", label: "Grasslands",       icon: "🌿", color: "#22c55e" }
  ];

  // ── localStorage helpers ──
  const STORAGE_KEY = `worldatlas_user_${countryName}`;
  function loadUserData() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
    catch { return {}; }
  }
  function saveUserData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  // Hidden built-in items (deleted by user)
  const HIDDEN_KEY = `worldatlas_hidden_${countryName}`;
  function loadHidden() {
    try { return JSON.parse(localStorage.getItem(HIDDEN_KEY)) || {}; }
    catch { return {}; }
  }
  function saveHidden(data) {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(data));
  }

  // ── Merge built-in geo + user data ──
  const builtinGeo = COUNTRY_GEO[countryName];
  const hasBuiltinData = !!builtinGeo;

  // Build merged data: { places: [...], rivers: [...], ... }
  // Each item has: name, desc, lat, lng, source ("builtin" | "user")
  function getMergedData() {
    const userData = loadUserData();
    const hidden = loadHidden();
    const merged = {};
    FEATURES.forEach(f => {
      const hiddenNames = hidden[f.key] || [];
      const builtIn = (builtinGeo && builtinGeo[f.key])
        ? builtinGeo[f.key].filter(i => !hiddenNames.includes(i.name)).map(i => ({ ...i, source: "builtin" }))
        : [];
      const user = (userData[f.key] || []).map(i => ({ ...i, source: "user" }));
      merged[f.key] = [...builtIn, ...user];
    });
    return merged;
  }

  // Center/zoom from builtin or defaults
  const geoCenter = builtinGeo ? { lat: builtinGeo.lat, lng: builtinGeo.lng, zoom: builtinGeo.zoom }
                                : { lat: 20, lng: 0, zoom: 2 };

  // If no builtin data, show noDataSection but still allow adding
  const noDataSection = document.getElementById("noDataSection");
  const toggleSection = document.querySelector(".toggle-section");
  const mapSection = document.querySelector(".map-section");
  const featuresSection = document.querySelector(".features-section");

  // Always show toggle, map, and features sections now
  toggleSection.style.display = "";
  mapSection.style.display = "";
  featuresSection.style.display = "";

  if (!hasBuiltinData) {
    // Check if user has any saved data
    const ud = loadUserData();
    const hasUserData = FEATURES.some(f => (ud[f.key] || []).length > 0);
    if (!hasUserData) noDataSection.style.display = "block";
  }

  // ── State ──
  const activeFeatures = new Set();
  const markerGroups = {};

  // ── Init Map ──
  const map = L.map("map", {
    center: [geoCenter.lat, geoCenter.lng], zoom: geoCenter.zoom,
    zoomControl: true, scrollWheelZoom: true
  });
  L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
    attribution: '© <a href="https://carto.com/">CARTO</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19, subdomains: "abcd"
  }).addTo(map);

  // ── Build marker groups from merged data ──
  function rebuildMarkerGroups() {
    const merged = getMergedData();
    FEATURES.forEach(feat => {
      // Remove old group from map if present
      if (markerGroups[feat.key]) {
        map.removeLayer(markerGroups[feat.key]);
      }
      const group = L.layerGroup();
      const items = merged[feat.key] || [];
      items.forEach(item => {
        if (!item.lat || !item.lng) return;
        const isUser = item.source === "user";
        const icon = L.divIcon({
          className: "custom-marker",
          html: `<div style="width:30px;height:30px;border-radius:50%;background:${feat.color};display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 2px 10px ${feat.color}88;border:2px solid ${isUser ? '#a855f7' : '#fff'};cursor:pointer;">${feat.icon}</div>`,
          iconSize: [30, 30], iconAnchor: [15, 15]
        });
        const marker = L.marker([item.lat, item.lng], { icon });
        marker.bindPopup(
          `<div class="popup-title">${item.name} ${isUser ? '<span style="font-size:0.7rem;background:rgba(168,85,247,0.2);color:#c084fc;padding:1px 6px;border-radius:8px;">Added by you</span>' : ''}</div>` +
          `<div class="popup-type">${feat.label}</div>` +
          `<div style="margin-top:6px;font-size:0.85rem;">${item.desc || ''}</div>`
        );
        group.addLayer(marker);
      });
      markerGroups[feat.key] = group;
      // Re-add to map if was active
      if (activeFeatures.has(feat.key)) group.addTo(map);
    });
  }

  rebuildMarkerGroups();

  // ── Toggle Buttons ──
  const toggleGrid = document.getElementById("toggleGrid");
  function renderToggles() {
    toggleGrid.innerHTML = "";
    const merged = getMergedData();
    FEATURES.forEach(feat => {
      const count = (merged[feat.key] || []).length;
      const btn = document.createElement("div");
      btn.className = "toggle-btn" + (activeFeatures.has(feat.key) ? " active" : "");
      btn.dataset.key = feat.key;
      btn.style.setProperty("--toggle-color", feat.color);
      btn.innerHTML =
        `<div class="toggle-check">${activeFeatures.has(feat.key) ? "✓" : "○"}</div>` +
        `<div class="toggle-emoji">${feat.icon}</div>` +
        `<div class="toggle-label">${feat.label}</div>` +
        `<div class="toggle-count">${count} found</div>`;
      btn.addEventListener("click", () => toggleFeature(feat.key));
      toggleGrid.appendChild(btn);
    });
  }
  renderToggles();

  function toggleFeature(key) {
    if (activeFeatures.has(key)) {
      activeFeatures.delete(key);
      map.removeLayer(markerGroups[key]);
    } else {
      activeFeatures.add(key);
      markerGroups[key].addTo(map);
    }
    renderToggles();
    updateLegend();
    renderFeatureCards();
    fitMapToActive();
  }

  function fitMapToActive() {
    const layers = [];
    activeFeatures.forEach(key => {
      markerGroups[key].eachLayer(l => layers.push(l));
    });
    if (layers.length > 1) {
      map.fitBounds(L.featureGroup(layers).getBounds().pad(0.2), { duration: 0.8 });
    } else if (layers.length === 1) {
      map.flyTo(layers[0].getLatLng(), Math.max(geoCenter.zoom + 2, 8), { duration: 0.8 });
    } else {
      map.flyTo([geoCenter.lat, geoCenter.lng], geoCenter.zoom, { duration: 0.6 });
    }
  }

  function updateLegend() {
    const legend = document.getElementById("mapLegend");
    if (activeFeatures.size === 0) { legend.classList.remove("visible"); return; }
    legend.classList.add("visible");
    legend.innerHTML = `<h3>Active Layers</h3><div class="legend-items">${
      FEATURES.filter(f => activeFeatures.has(f.key))
        .map(f => `<div class="legend-item"><span class="legend-dot" style="background:${f.color}"></span>${f.label}</div>`).join("")
    }</div>`;
  }

  // ── Feature Cards ──
  function renderFeatureCards() {
    const grid = document.getElementById("featuresGrid");
    grid.innerHTML = "";
    if (activeFeatures.size === 0) {
      grid.innerHTML = `<div class="no-features-msg" style="grid-column:1/-1;"><div class="nf-icon">👆</div><p>Select a feature above to explore it on the map</p></div>`;
      return;
    }
    const merged = getMergedData();
    FEATURES.filter(f => activeFeatures.has(f.key)).forEach((feat, idx) => {
      const items = merged[feat.key] || [];
      const card = document.createElement("div");
      card.className = "feature-card";
      card.style.animationDelay = `${idx * 0.1}s`;
      card.innerHTML =
        `<div class="feature-card-header">` +
          `<div class="feature-icon" style="background:${feat.color}22;color:${feat.color}">${feat.icon}</div>` +
          `<h3>${feat.label}</h3>` +
          `<button class="inline-add-btn" title="Add ${feat.label}" data-key="${feat.key}">+ Add</button>` +
          `<span class="count">${items.length} found</span>` +
        `</div>` +
        `<div class="feature-list">${
          items.length === 0
            ? `<div class="empty-msg">No ${feat.label.toLowerCase()} yet — add some!</div>`
            : items.map((item, i) =>
              `<div class="feature-item" data-lat="${item.lat}" data-lng="${item.lng}" data-key="${feat.key}" data-idx="${i}" data-source="${item.source}">` +
                `<div class="feature-item-name">` +
                  `${item.name} ` +
                  (item.source === "user" ? `<span class="user-badge">You</span>` : "") +
                  `<button class="locate-btn" title="Show on map">📍</button>` +
                  `<button class="delete-btn" title="Remove" data-key="${feat.key}" data-name="${item.name}" data-source="${item.source}">✕</button>` +
                `</div>` +
                `<div class="feature-item-desc">${item.desc || ''}</div>` +
              `</div>`
            ).join("")
        }</div>`;
      grid.appendChild(card);
    });

    // Add handlers for inline Add buttons
    grid.querySelectorAll(".inline-add-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        openAddModal(btn.dataset.key);
      });
    });

    // Locate handlers
    grid.querySelectorAll(".feature-item").forEach(item => {
      item.addEventListener("click", (e) => {
        if (e.target.closest(".delete-btn")) return; // don't locate if deleting
        const lat = parseFloat(item.dataset.lat);
        const lng = parseFloat(item.dataset.lng);
        if (isNaN(lat) || isNaN(lng)) return;
        map.flyTo([lat, lng], Math.max(geoCenter.zoom + 2, 8), { duration: 1 });
        activeFeatures.forEach(key => {
          markerGroups[key].eachLayer(m => {
            const p = m.getLatLng();
            if (Math.abs(p.lat - lat) < 0.01 && Math.abs(p.lng - lng) < 0.01) m.openPopup();
          });
        });
        document.querySelector(".map-section").scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });

    // Delete handlers
    grid.querySelectorAll(".delete-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const key = btn.dataset.key;
        const name = btn.dataset.name;
        const source = btn.dataset.source;

        if (source === "user") {
          const userData = loadUserData();
          if (userData[key]) {
            userData[key] = userData[key].filter(i => i.name !== name);
            saveUserData(userData);
          }
        } else {
          // Hide built-in item
          const hidden = loadHidden();
          if (!hidden[key]) hidden[key] = [];
          if (!hidden[key].includes(name)) hidden[key].push(name);
          saveHidden(hidden);
        }

        rebuildMarkerGroups();
        renderToggles();
        renderFeatureCards();
        showToast(`🗑️ Removed "${name}"`, "success");
      });
    });
  }

  renderFeatureCards();

  // ══════════════════════════════════════
  //   ADD FEATURE — Modal + Geocoding
  // ══════════════════════════════════════

  const addOverlay = document.getElementById("addModalOverlay");
  const addForm = document.getElementById("addFeatureForm");
  const addCategoryInput = document.getElementById("addCategory");
  const addNameInput = document.getElementById("addName");
  const addDescInput = document.getElementById("addDesc");
  const addSubmitBtn = document.getElementById("addSubmitBtn");
  const formError = document.getElementById("formError");
  let selectedCategory = null;

  // Open / Close
  document.getElementById("fabAdd").addEventListener("click", openAddModal);
  document.getElementById("addModalClose").addEventListener("click", closeAddModal);
  document.getElementById("addCancelBtn").addEventListener("click", closeAddModal);
  addOverlay.addEventListener("click", e => { if (e.target === addOverlay) closeAddModal(); });

  function openAddModal(preselectKey = null) {
    // If called via Event object, it's nullish
    if (typeof preselectKey === 'object') preselectKey = null;
    addOverlay.classList.add("active");
    document.body.style.overflow = "hidden";
    selectedCategory = preselectKey;
    addCategoryInput.value = preselectKey || "";
    addNameInput.value = "";
    addDescInput.value = "";
    formError.style.display = "none";
    addSubmitBtn.disabled = true;
    renderCategoryPicker();
    validateForm();
    setTimeout(() => addNameInput.focus(), 100);
  }
  function closeAddModal() {
    addOverlay.classList.remove("active");
    document.body.style.overflow = "";
  }

  // Category Picker
  function renderCategoryPicker() {
    const picker = document.getElementById("categoryPicker");
    picker.innerHTML = FEATURES.map(f =>
      `<div class="cat-option ${selectedCategory === f.key ? 'selected' : ''}" data-key="${f.key}" style="--cat-color:${f.color}">` +
        `<div class="cat-emoji">${f.icon}</div>` +
        `<div class="cat-name">${f.label}</div>` +
      `</div>`
    ).join("");
    picker.querySelectorAll(".cat-option").forEach(opt => {
      opt.addEventListener("click", () => {
        picker.querySelectorAll(".cat-option").forEach(o => o.classList.remove("selected"));
        opt.classList.add("selected");
        selectedCategory = opt.dataset.key;
        addCategoryInput.value = selectedCategory;
        validateForm();
      });
    });
  }

  // Validate
  addNameInput.addEventListener("input", validateForm);
  function validateForm() {
    addSubmitBtn.disabled = !(selectedCategory && addNameInput.value.trim().length >= 2);
  }

  // Submit — Geocode + Save
  addForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedCategory || !addNameInput.value.trim()) return;

    const name = addNameInput.value.trim();
    const desc = addDescInput.value.trim();
    const btnLabel = addSubmitBtn.querySelector(".btn-label");
    const btnLoader = addSubmitBtn.querySelector(".btn-loader");

    // Show loading
    btnLabel.style.display = "none";
    btnLoader.style.display = "inline";
    addSubmitBtn.disabled = true;
    formError.style.display = "none";

    try {
      // Geocode using Nominatim
      const query = `${name}, ${countryName}`;
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`;
      const res = await fetch(url, { headers: { "Accept-Language": "en" } });
      const data = await res.json();

      if (!data || data.length === 0) {
        formError.textContent = `❌ Could not find "${name}" on the map. Try a more specific name.`;
        formError.style.display = "block";
        return;
      }

      const lat = parseFloat(data[0].lat);
      const lng = parseFloat(data[0].lon);

      // Save to localStorage
      const userData = loadUserData();
      if (!userData[selectedCategory]) userData[selectedCategory] = [];

      // Avoid duplicates
      if (userData[selectedCategory].some(i => i.name === name)) {
        formError.textContent = `⚠️ "${name}" already exists in this category.`;
        formError.style.display = "block";
        return;
      }

      userData[selectedCategory].push({ name, desc: desc || data[0].display_name, lat, lng });
      saveUserData(userData);

      // Rebuild everything
      rebuildMarkerGroups();
      renderToggles();

      // Auto-activate the category and show on map
      if (!activeFeatures.has(selectedCategory)) {
        activeFeatures.add(selectedCategory);
        markerGroups[selectedCategory].addTo(map);
      }
      renderToggles();
      renderFeatureCards();
      updateLegend();

      // Fly to new marker
      map.flyTo([lat, lng], Math.max(geoCenter.zoom + 2, 8), { duration: 1.2 });

      // Hide no-data message if showing
      noDataSection.style.display = "none";

      closeAddModal();
      showToast(`✅ "${name}" added to ${FEATURES.find(f => f.key === selectedCategory).label}!`, "success");

    } catch (err) {
      formError.textContent = `❌ Network error. Please check your internet connection.`;
      formError.style.display = "block";
    } finally {
      btnLabel.style.display = "inline";
      btnLoader.style.display = "none";
      addSubmitBtn.disabled = false;
    }
  });

  // ── Toast ──
  function showToast(msg, type) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.className = "toast show " + (type || "");
    setTimeout(() => { toast.className = "toast"; }, 3000);
  }

  // ══════════════════════════════════════
  //   STUDY DOCUMENTS — IndexedDB
  // ══════════════════════════════════════
  const DB_NAME = "WorldAtlasDB";
  const STORE_NAME = "documents";
  let db;

  const docUploadBtn = document.getElementById("docUploadBtn");
  const docUploadInput = document.getElementById("docUploadInput");
  const documentsGrid = document.getElementById("documentsGrid");
  const noDocsMsg = document.getElementById("noDocsMsg");

  // Init DB
  const request = indexedDB.open(DB_NAME, 1);
  request.onupgradeneeded = (e) => {
    const db = e.target.result;
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      const store = db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
      store.createIndex("country", "country", { unique: false });
    }
  };
  request.onsuccess = (e) => {
    db = e.target.result;
    loadDocuments();
  };
  request.onerror = () => { console.error("IndexedDB error"); };

  // Trigger file input
  if (docUploadBtn) {
    docUploadBtn.addEventListener("click", () => docUploadInput.click());
  }

  // Handle file selection
  if (docUploadInput) {
    docUploadInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      
      const ext = file.name.split('.').pop().toLowerCase();
      if (!["pdf", "ppt", "pptx"].includes(ext)) {
        showToast("❌ Only PDF and PPT/PPTX allowed", "error");
        docUploadInput.value = "";
        return;
      }

      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.add({
        country: countryName,
        name: file.name,
        type: file.type || ext,
        ext: ext,
        size: file.size,
        blob: file,
        date: new Date().getTime()
      });

      tx.oncomplete = () => {
        showToast("✅ Document uploaded!", "success");
        loadDocuments();
      };
      docUploadInput.value = "";
    });
  }

  function formatBytes(bytes, decimals = 2) {
    if (!+bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
  }

  function loadDocuments() {
    if (!db || !documentsGrid) return;
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const index = store.index("country");
    const req = index.getAll(countryName);

    req.onsuccess = () => {
      const docs = req.result;
      documentsGrid.innerHTML = "";
      if (docs.length === 0) {
        noDocsMsg.style.display = "block";
      } else {
        noDocsMsg.style.display = "none";
        docs.forEach(doc => {
          const card = document.createElement("div");
          card.className = "doc-card";
          
          const isPdf = doc.ext === "pdf";
          card.innerHTML = `
            <div class="doc-icon ${isPdf ? 'pdf' : 'pptx'}">${isPdf ? 'PDF' : 'PPT'}</div>
            <div class="doc-info">
              <div class="doc-name" title="${doc.name}">${doc.name}</div>
              <div class="doc-size">${formatBytes(doc.size)}</div>
            </div>
            <button class="doc-delete" title="Delete">✕</button>
          `;

          // Open blob URL on click
          card.addEventListener("click", (e) => {
            if (e.target.closest(".doc-delete")) return;
            const url = URL.createObjectURL(doc.blob);
            window.open(url, "_blank");
            // small cleanup after opening
            setTimeout(() => URL.revokeObjectURL(url), 10000); 
          });

          // Delete
          card.querySelector(".doc-delete").addEventListener("click", (e) => {
            e.stopPropagation();
            const dTx = db.transaction(STORE_NAME, "readwrite");
            dTx.objectStore(STORE_NAME).delete(doc.id);
            dTx.oncomplete = () => {
              showToast("🗑️ Document removed", "success");
              loadDocuments();
            };
          });

          documentsGrid.appendChild(card);
        });
      }
    };
  }

})();
