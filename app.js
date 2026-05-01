/* ===== World Atlas — Main Application Logic ===== */
(function () {
  "use strict";

  // ── Stars Background ──
  const starsEl = document.getElementById("stars");
  for (let i = 0; i < 120; i++) {
    const s = document.createElement("div");
    const size = Math.random() * 2.5 + 1;
    Object.assign(s.style, {
      position: "absolute",
      width: size + "px", height: size + "px",
      background: "#fff", borderRadius: "50%",
      top: Math.random() * 100 + "%", left: Math.random() * 100 + "%",
      opacity: Math.random() * 0.6 + 0.2,
      animation: `twinkle ${Math.random() * 4 + 3}s ease-in-out infinite ${Math.random() * 4}s`
    });
    starsEl.appendChild(s);
  }
  const style = document.createElement("style");
  style.textContent = `@keyframes twinkle{0%,100%{opacity:0.2}50%{opacity:0.8}}`;
  document.head.appendChild(style);

  // ── Header Scroll ──
  const header = document.getElementById("header");
  window.addEventListener("scroll", () => {
    header.classList.toggle("scrolled", window.scrollY > 60);
  });

  // ── Mobile Menu ──
  document.getElementById("mobileMenuBtn").addEventListener("click", () => {
    document.getElementById("nav").classList.toggle("open");
  });

  // ── Smooth scroll for nav links ──
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', () => {
      document.getElementById("nav").classList.remove("open");
    });
  });

  // ── Stats Counter Animation ──
  const counters = document.querySelectorAll(".stat-card");
  const observed = new Set();
  const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && !observed.has(entry.target)) {
        observed.add(entry.target);
        const el = entry.target.querySelector(".stat-number");
        const target = parseInt(entry.target.dataset.count);
        animateCount(el, target);
      }
    });
  }, { threshold: 0.5 });
  counters.forEach(c => counterObserver.observe(c));

  function animateCount(el, target) {
    let current = 0;
    const step = Math.max(1, Math.floor(target / 60));
    const timer = setInterval(() => {
      current += step;
      if (current >= target) { current = target; clearInterval(timer); }
      el.textContent = current;
    }, 25);
  }

  // ── Render Continent Cards ──
  const grid = document.getElementById("continentGrid");
  CONTINENTS_DATA.forEach((continent, i) => {
    const card = document.createElement("div");
    card.className = "continent-card";
    card.style.setProperty("--c", continent.color);
    card.style.cssText += `animation: fadeUp 0.6s ease ${i * 0.1}s both;`;
    card.innerHTML = `
      <div style="position:absolute;top:0;left:0;right:0;height:4px;background:${continent.gradient};border-radius:16px 16px 0 0;"></div>
      <div class="card-emoji">${continent.emoji}</div>
      <div class="card-name">${continent.name}</div>
      <div class="card-desc">${continent.description}</div>
      <div class="card-meta">
        <span class="card-count" style="background:${continent.color}22;color:${continent.color}">
          🏳️ ${continent.countries.length} ${continent.countries.length === 1 ? 'entry' : 'countries'}
        </span>
      </div>
      <div class="card-fact">${continent.funFact}</div>
    `;
    card.addEventListener("click", () => openModal(continent));
    grid.appendChild(card);
  });

  // Add fadeUp animation
  const fadeStyle = document.createElement("style");
  fadeStyle.textContent = `@keyframes fadeUp{from{opacity:0;transform:translateY(30px)}to{opacity:1;transform:translateY(0)}}`;
  document.head.appendChild(fadeStyle);

  // ── Modal ──
  const overlay = document.getElementById("modalOverlay");
  const modalClose = document.getElementById("modalClose");
  const modalSearchInput = document.getElementById("modalSearchInput");
  let currentContinent = null;

  function openModal(continent) {
    currentContinent = continent;
    document.getElementById("modalEmoji").textContent = continent.emoji;
    document.getElementById("modalTitle").textContent = continent.name;
    document.getElementById("modalSubtitle").textContent = continent.description;
    modalSearchInput.value = "";
    renderCountryList(continent.countries, continent.color, continent.name);
    overlay.classList.add("active");
    document.body.style.overflow = "hidden";
    modalSearchInput.addEventListener("input", () => {
      const q = modalSearchInput.value.toLowerCase();
      const filtered = continent.countries.filter(c =>
        c.name.toLowerCase().includes(q) || c.capital.toLowerCase().includes(q)
      );
      renderCountryList(filtered, continent.color, continent.name);
    });
  }

  function renderCountryList(countries, color, continentName) {
    const body = document.getElementById("modalBody");
    body.innerHTML = `<div class="country-list">${countries.map((c, i) => `
      <a href="country.html?country=${encodeURIComponent(c.name)}&continent=${encodeURIComponent(continentName)}" class="country-item" style="text-decoration:none;color:inherit;">
        <div class="country-name">
          <span class="country-index" style="background:${color}22;color:${color}">${i + 1}</span>
          ${c.name}
        </div>
        <div class="capital-name" style="display:flex;align-items:center;gap:8px;">${c.capital}
          <span style="font-size:0.75rem;background:rgba(129,140,248,0.15);color:var(--accent);padding:2px 8px;border-radius:20px;">Explore →</span>
        </div>
      </a>`).join("")}</div>`;
  }

  function closeModal() {
    overlay.classList.remove("active");
    document.body.style.overflow = "";
  }
  modalClose.addEventListener("click", closeModal);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  // ── Global Search ──
  const searchInput = document.getElementById("searchInput");
  const searchResults = document.getElementById("searchResults");

  searchInput.addEventListener("input", () => {
    const q = searchInput.value.toLowerCase().trim();
    if (q.length < 2) { searchResults.classList.remove("active"); return; }
    let results = [];
    CONTINENTS_DATA.forEach(cont => {
      cont.countries.forEach(c => {
        if (c.name.toLowerCase().includes(q) || c.capital.toLowerCase().includes(q)) {
          results.push({ ...c, continent: cont.name, emoji: cont.emoji, color: cont.color, continentData: cont });
        }
      });
    });
    if (results.length === 0) {
      searchResults.innerHTML = `<div style="padding:16px;text-align:center;color:var(--text-dim)">No results found</div>`;
    } else {
      searchResults.innerHTML = results.slice(0, 15).map(r => `
        <a href="country.html?country=${encodeURIComponent(r.name)}&continent=${encodeURIComponent(r.continent)}" class="search-result-item" style="text-decoration:none;color:inherit;">
          <div><span class="sr-country">${r.emoji} ${r.name}</span> — <span class="sr-capital">${r.capital}</span></div>
          <span class="sr-continent">${r.continent}</span>
        </a>`).join("");
    }
    searchResults.classList.add("active");
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-bar")) searchResults.classList.remove("active");
  });
})();
