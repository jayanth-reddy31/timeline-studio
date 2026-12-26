(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const CONFIG = window.TL_CONFIG || {};
  const WORKS = window.TL_WORKS || [];
  const byId = new Map(WORKS.map((w) => [w.id, w]));

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const hasGsap = typeof window.gsap !== "undefined";

  const KIND_LABEL = { video: "Edit", reel: "Reel", poster: "Poster" };
  const FILTER_LABEL = {
    editing: "Video Editing",
    shorts: "Shorts / Reels",
    posters: "Posters & Graphics",
  };
  const FPS = 25;

  const timecode = (seconds) => {
    const s = Math.max(0, seconds || 0);
    const pad = (n) => String(Math.floor(n)).padStart(2, "0");
    return `${pad(s / 3600)}:${pad((s / 60) % 60)}:${pad(s % 60)}:${pad((s % 1) * FPS)}`;
  };

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  /* ---------------------------------------------------------------------
     Saved Shortlist State (Contra-style stacked heart shortlist)
     --------------------------------------------------------------------- */
  const savedIds = new Set();
  try {
    const raw = JSON.parse(localStorage.getItem("tl-saved") || "[]");
    if (Array.isArray(raw)) raw.forEach((id) => byId.has(id) && savedIds.add(id));
  } catch { /* ignore */ }

  function persistSaved() {
    try { localStorage.setItem("tl-saved", JSON.stringify([...savedIds])); } catch { /* ignore */ }
    $$("[data-saved-count]").forEach((el) => (el.textContent = String(savedIds.size)));
  }

  function toggleSaved(id) {
    if (savedIds.has(id)) savedIds.delete(id);
    else savedIds.add(id);
    persistSaved();
    $$(`.tile[data-work-id="${CSS.escape(id)}"]`).forEach((el) => {
      el.classList.toggle("is-saved", savedIds.has(id));
    });
    if (filterMode === "saved") applyFilters();
  }

  /* ---------------------------------------------------------------------
     Client Roster (including Gujraj, without 'NEW' badge)
     --------------------------------------------------------------------- */
  const CLIENTS = [
    { key: "EVORA", name: "EVORA", sector: "EV Charging · DePIN", match: /evora|raj pratap/i },
    { key: "Float", name: "Float Finance", sector: "Solana · DeFi Credit", match: /float/i },
    { key: "Gujraj", name: "Gujraj", sector: "Indian Cuisine · UK", match: /gujraj/i },
    { key: "Priya", name: "Priya", sector: "Creator · Lifestyle", match: /^priya/i },
    { key: "R3spawn", name: "R3spawn", sector: "Creator · Gaming", match: /r3spawn/i },
    { key: "Stylfort", name: "Stylfort", sector: "Apparel · Editorial", match: /stylfort/i },
    { key: "Treevenii", name: "Treevenii", sector: "Indian Fashion", match: /treevenii/i },
  ];
  CLIENTS.forEach((c) => {
    c.works = WORKS.filter((w) => c.match.test(w.client));
  });

  /* ---------------------------------------------------------------------
     Config, Theme, Clock & Dynamic Stats
     --------------------------------------------------------------------- */
  function bindConfig() {
    $$("[data-config-text='email']").forEach((el) => (el.textContent = CONFIG.email || ""));
    $$("[data-config-href='mailto']").forEach((el) => {
      if (CONFIG.email) el.href = `mailto:${CONFIG.email}`;
      else el.hidden = true;
    });
    $$("[data-social]").forEach((a) => {
      const url = CONFIG.socials?.[a.dataset.social];
      if (url) a.href = url;
      else a.parentElement.hidden = true;
    });

    const viewsText = `${CONFIG.stats?.views?.value || 10}${CONFIG.stats?.views?.suffix || "M+"}`;
    $$("[data-stat-views], [data-modal-stat-views]").forEach((el) => (el.textContent = viewsText));
    $$("[data-stat-projects]").forEach((el) => (el.textContent = String(WORKS.length)));
    $$("[data-modal-stat-projects]").forEach((el) => (el.textContent = `${WORKS.length}+`));
    $$("[data-stat-brands]").forEach((el) => (el.textContent = String(CLIENTS.length)));
    $$("[data-modal-stat-clients]").forEach((el) => (el.textContent = `${CLIENTS.length}+`));
    persistSaved();
  }

  function initTheme() {
    const root = document.documentElement;
    const btn = $("[data-theme-toggle]");
    const meta = $("meta[name='theme-color']");
    const apply = (theme) => {
      root.dataset.theme = theme;
      const light = theme === "light";
      btn.setAttribute("aria-pressed", String(light));
      btn.setAttribute("aria-label", light ? "Switch to dark mode" : "Switch to light mode");
      meta.content = light ? "#ffffff" : "#050506";
    };
    apply(root.dataset.theme === "light" ? "light" : "dark");
    btn.addEventListener("click", () => {
      const next = root.dataset.theme === "light" ? "dark" : "light";
      root.classList.add("theme-anim");
      apply(next);
      try { localStorage.setItem("tl-theme", next); } catch { /* ignore */ }
      setTimeout(() => root.classList.remove("theme-anim"), 500);
    });
  }

  function startClock() {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const els = $$("[data-clock]");
    const tick = () => els.forEach((el) => (el.textContent = `BLR ${fmt.format(new Date())} IST`));
    tick();
    setInterval(tick, 1000);
  }

  /* ---------------------------------------------------------------------
     Curated Interleaved Portfolio Order
     --------------------------------------------------------------------- */
  const ORDERED_WORKS = (() => {
    const buckets = { video: [], reel: [], poster: [] };
    WORKS.forEach((w) => buckets[w.kind]?.push(w));
    const out = [];
    const pattern = ["video", "reel", "poster", "reel", "video", "poster", "reel", "reel"];
    while (out.length < WORKS.length) {
      let added = false;
      for (const k of pattern) {
        if (buckets[k].length) {
          out.push(buckets[k].shift());
          added = true;
        }
      }
      if (!added) break;
    }
    return out;
  })();

  /* ---------------------------------------------------------------------
     Omnidirectional 2D Infinite Canvas Engine (Contra-style, Cross-Device)
     --------------------------------------------------------------------- */
  const viewport = $("#canvas-viewport");
  const cameraEl = $("[data-camera]");
  const tilesRoot = $("[data-tiles]");
  const heroHub = $("[data-hero-hub]");
  const floatingDock = $("[data-floating-dock]");
  const backCenterPill = $(".back-center-pill");
  const coordsEl = $("[data-coords]");
  const panHint = $("[data-pan-hint]");

  let filterMode = "all"; // 'all' | 'editing' | 'shorts' | 'posters' | 'saved'
  let clientFilter = "";  // '' or client key
  let activeItems = [...ORDERED_WORKS];

  // Camera coordinates (world offset from center (0,0))
  let camX = 0;
  let camY = 0;
  let targetX = 0;
  let targetY = 0;
  let activePointerId = null;
  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let velX = 0;
  let velY = 0;
  let hasPannedOnce = false;

  // Periodic 2D world geometry
  let GUTTER = 12;
  let COL_W = 312;
  let COLS = 8;
  let WORLD_W = 0;
  let WORLD_H = 0;
  let baseSlots = [];
  const mountedTiles = new Map();

  function parseAspect(w) {
    if (w.kind === "reel") return 9 / 16;
    if (w.ar) {
      const parts = w.ar.split("/").map((n) => parseFloat(n.trim()));
      if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
        return parts[0] / parts[1];
      }
    }
    return w.orientation === "landscape" ? 16 / 9 : 4 / 5;
  }

  function itemMatches(w) {
    if (filterMode === "saved" && !savedIds.has(w.id)) return false;
    if (filterMode !== "all" && filterMode !== "saved" && !w.tags.includes(filterMode)) return false;
    if (clientFilter) {
      const c = CLIENTS.find((cl) => cl.key === clientFilter);
      if (c && !c.match.test(w.client)) return false;
    }
    return true;
  }

  /**
   * Builds a seamless 2D periodic masonry tile map across Desktop, Tablet & Mobile
   * with an exact auto-measured central Hero Hub opening at (0,0).
   */
  function buildWorldLayout() {
    const vw = window.innerWidth;
    const isMobile = vw <= 700;
    const isTablet = vw > 700 && vw <= 1120;
    GUTTER = isMobile ? 10 : 12;

    if (isMobile) {
      // Size 2 center columns to ~86% of phone screen so surrounding left/right tiles peek in cleanly!
      COL_W = Math.max(148, Math.min(205, Math.floor((vw * 0.86 - GUTTER) / 2)));
      COLS = 6;
    } else if (isTablet) {
      COL_W = Math.max(220, Math.min(272, Math.floor((vw * 0.66 - GUTTER) / 2)));
      COLS = 6;
    } else {
      COL_W = 312;
      COLS = 8;
    }

    const heroCols = 2;
    const heroW = heroCols * COL_W + (heroCols - 1) * GUTTER;

    // Auto-measure natural Hero Hub height at heroW so content never overflows or clips on any device!
    heroHub.style.width = `${heroW}px`;
    heroHub.style.height = "auto";
    const naturalH = Math.ceil(heroHub.getBoundingClientRect().height);
    const minHeroH = isMobile ? 370 : 408;
    const heroH = Math.max(minHeroH, naturalH);

    heroHub.style.height = `${heroH}px`;
    heroHub.style.left = `${-Math.round(heroW / 2)}px`;
    heroHub.style.top = `${-Math.round(heroH / 2)}px`;

    WORLD_W = COLS * (COL_W + GUTTER);

    const pool = activeItems.length ? activeItems : ORDERED_WORKS;
    const minCardsTotal = COLS * 10;
    const expanded = [];
    while (expanded.length < Math.max(pool.length, minCardsTotal)) {
      for (let i = 0; i < pool.length; i++) {
        expanded.push({ work: pool[i], poolIdx: i });
        if (expanded.length >= Math.max(pool.length, minCardsTotal)) break;
      }
    }

    const cLeft = COLS / 2 - 1;
    const cRight = COLS / 2;

    const colItems = Array.from({ length: COLS }, () => []);
    const colHeights = Array.from({ length: COLS }, (_, c) =>
      c === cLeft || c === cRight ? heroH + GUTTER : 0
    );

    expanded.forEach((entry) => {
      let bestCol = 0;
      for (let c = 1; c < COLS; c++) {
        if (colHeights[c] < colHeights[bestCol]) bestCol = c;
      }
      const ar = Math.max(0.56, Math.min(1.85, parseAspect(entry.work)));
      const rawH = Math.round(COL_W / ar);
      colItems[bestCol].push({ ...entry, rawH });
      colHeights[bestCol] += rawH + GUTTER;
    });

    const avgH = colHeights.reduce((a, b) => a + b, 0) / COLS;
    WORLD_H = Math.max(Math.round(avgH), heroH + 900);

    baseSlots = [];
    let slotCounter = 0;

    for (let c = 0; c < COLS; c++) {
      const items = colItems[c];
      if (!items.length) continue;

      const x = Math.round((c - COLS / 2) * (COL_W + GUTTER) + GUTTER / 2);
      const isCenterCol = c === cLeft || c === cRight;
      const availableH = isCenterCol
        ? WORLD_H - heroH - GUTTER * (items.length + 1)
        : WORLD_H - GUTTER * items.length;
      const sumRaw = items.reduce((acc, it) => acc + it.rawH, 0) || 1;
      const scale = availableH / sumRaw;

      if (isCenterCol) {
        let curY = Math.round(heroH / 2 + GUTTER);
        const endY = Math.round(WORLD_H - heroH / 2 - GUTTER);
        items.forEach((it, idx) => {
          const h = idx === items.length - 1
            ? Math.max(120, endY - curY)
            : Math.max(120, Math.round(it.rawH * scale));
          baseSlots.push({
            slotId: slotCounter++,
            work: it.work,
            poolIdx: it.poolIdx,
            x,
            y: curY,
            w: COL_W,
            h,
          });
          curY += h + GUTTER;
        });
      } else {
        const staggerOffset = (c % 2 === 0 ? -0.35 : -0.5) * WORLD_H;
        let curY = Math.round(staggerOffset);
        const targetEnd = Math.round(staggerOffset + WORLD_H - GUTTER);
        items.forEach((it, idx) => {
          const h = idx === items.length - 1
            ? Math.max(120, targetEnd - curY)
            : Math.max(120, Math.round(it.rawH * scale));
          baseSlots.push({
            slotId: slotCounter++,
            work: it.work,
            poolIdx: it.poolIdx,
            x,
            y: curY,
            w: COL_W,
            h,
          });
          curY += h + GUTTER;
        });
      }
    }

    mountedTiles.forEach(({ el, video }) => {
      if (video) video.pause();
      el.remove();
    });
    mountedTiles.clear();
    syncVisibleTiles();
  }

  function createTileElement(slot, wx, wy) {
    const w = slot.work;
    const el = document.createElement("article");
    const saved = savedIds.has(w.id);
    const dimmed = activeItems.length === 0;
    el.className = `tile tile--${w.kind}${saved ? " is-saved" : ""}${dimmed ? " is-dimmed" : ""}`;
    el.dataset.workId = w.id;
    el.dataset.poolIdx = String(slot.poolIdx);
    el.style.width = `${slot.w}px`;
    el.style.height = `${slot.h}px`;
    el.style.transform = `translate3d(${wx}px, ${wy}px, 0)`;

    const initial = (w.client || "T").trim().charAt(0).toUpperCase();
    const kindLabel = KIND_LABEL[w.kind] || "Work";

    el.innerHTML = `
      <div class="tile__media">
        <img src="${w.thumb}" alt="${escapeHtml(w.title)} — ${escapeHtml(w.client)}" loading="lazy" decoding="async" draggable="false" />
        ${w.kind === "video" ? `<video muted loop playsinline preload="none" data-src="${w.src}"></video>` : ""}
      </div>
      <span class="tile__kind"><i></i>${kindLabel}</span>
      <div class="tile__actions" data-no-pan>
        <button type="button" class="tile__save" aria-label="Save ${escapeHtml(w.title)}" data-tile-save>
          <svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.7-9.3-9C1.3 8.1 3.4 4.5 7 4.5c2.1 0 3.8 1.1 5 2.8 1.2-1.7 2.9-2.8 5-2.8 3.6 0 5.7 3.6 4.3 7-1.8 4.3-9.3 9-9.3 9z"/></svg>
        </button>
        <button type="button" class="tile__brief-btn" data-tile-brief>Send brief</button>
      </div>
      <div class="tile__overlay">
        <h3 class="tile__title">${escapeHtml(w.title)}</h3>
        <div class="tile__sub">
          <span class="tile__avatar">${escapeHtml(initial)}</span>
          <span>${escapeHtml(w.client)}</span>
        </div>
      </div>
      ${w.kind !== "poster" ? `<span class="tile__progress"><span></span></span>` : ""}
    `;

    const video = w.kind === "video" ? $("video", el) : null;
    const bar = video ? $(".tile__progress span", el) : null;

    if (video) {
      video.addEventListener("timeupdate", () => {
        if (video.duration && bar) {
          bar.style.transform = `scaleX(${video.currentTime / video.duration})`;
        }
      });
      if (canHover) {
        el.addEventListener("pointerenter", () => {
          if (isDragging) return;
          if (!video.src) video.src = video.dataset.src;
          video.play().then(() => el.classList.add("is-playing")).catch(() => {});
        });
        el.addEventListener("pointerleave", () => {
          video.pause();
          el.classList.remove("is-playing");
        });
      }
    }

    $("[data-tile-save]", el).addEventListener("click", (e) => {
      e.stopPropagation();
      toggleSaved(w.id);
    });

    $("[data-tile-brief]", el).addEventListener("click", (e) => {
      e.stopPropagation();
      openBriefWithRef(w);
    });

    el.addEventListener("click", () => {
      if (dragMoved) return;
      const list = activeItems.length ? activeItems : ORDERED_WORKS;
      const idx = Math.max(0, list.findIndex((item) => item.id === w.id));
      ProjectModal.open(list, idx);
    });

    return { el, video };
  }

  function syncVisibleTiles() {
    if (!WORLD_W || !WORLD_H) return;
    const vw = viewport.clientWidth || window.innerWidth;
    const vh = viewport.clientHeight || window.innerHeight;
    const pad = vw <= 700 ? 220 : 340;

    const minWX = -camX - vw / 2 - pad;
    const maxWX = -camX + vw / 2 + pad;
    const minWY = -camY - vh / 2 - pad;
    const maxWY = -camY + vh / 2 + pad;

    const heroKX = Math.round(-camX / WORLD_W);
    const heroKY = Math.round(-camY / WORLD_H);
    const heroOffsetX = heroKX * WORLD_W;
    const heroOffsetY = heroKY * WORLD_H;
    heroHub.style.transform = `translate3d(${heroOffsetX}px, ${heroOffsetY}px, 0)`;

    const neededKeys = new Set();

    for (let i = 0; i < baseSlots.length; i++) {
      const slot = baseSlots[i];
      const kxStart = Math.floor((minWX - (slot.x + slot.w)) / WORLD_W) + 1;
      const kxEnd = Math.floor((maxWX - slot.x) / WORLD_W);
      if (kxStart > kxEnd) continue;

      const kyStart = Math.floor((minWY - (slot.y + slot.h)) / WORLD_H) + 1;
      const kyEnd = Math.floor((maxWY - slot.y) / WORLD_H);
      if (kyStart > kyEnd) continue;

      for (let kx = kxStart; kx <= kxEnd; kx++) {
        const wx = slot.x + kx * WORLD_W;
        for (let ky = kyStart; ky <= kyEnd; ky++) {
          const wy = slot.y + ky * WORLD_H;
          const key = `${slot.slotId}:${kx}:${ky}`;
          neededKeys.add(key);

          if (!mountedTiles.has(key)) {
            const mounted = createTileElement(slot, wx, wy);
            tilesRoot.appendChild(mounted.el);
            mountedTiles.set(key, mounted);
          }
        }
      }
    }

    mountedTiles.forEach((val, key) => {
      if (!neededKeys.has(key)) {
        if (val.video) val.video.pause();
        val.el.remove();
        mountedTiles.delete(key);
      }
    });
  }

  function updateHud() {
    const heroKX = Math.round(-camX / WORLD_W);
    const heroKY = Math.round(-camY / WORLD_H);
    const localDX = camX + heroKX * WORLD_W;
    const localDY = camY + heroKY * WORLD_H;
    const distFromHub = Math.hypot(localDX, localDY);
    const totalDistFromOrigin = Math.hypot(camX, camY);

    const offHub = distFromHub > 280;
    const offOrigin = totalDistFromOrigin > 130;

    if (floatingDock.hidden === offHub) {
      floatingDock.hidden = !offHub;
    }
    if (backCenterPill.hidden === offOrigin) {
      backCenterPill.hidden = !offOrigin;
    }

    if (!hasPannedOnce && totalDistFromOrigin > 60) {
      hasPannedOnce = true;
      if (panHint) panHint.style.opacity = "0.55";
    }

    if (coordsEl) {
      const rx = String(Math.round(-camX)).padStart(4, " ");
      const ry = String(Math.round(-camY)).padStart(4, " ");
      coordsEl.textContent = `X ${rx} · Y ${ry}`;
    }
  }

  /* ---------------------------------------------------------------------
     Camera Animation Loop (60fps GPU translate3d + touch/mouse inertia)
     --------------------------------------------------------------------- */
  let lastSyncX = Infinity;
  let lastSyncY = Infinity;

  function tickCamera() {
    if (!isDragging) {
      if (Math.abs(velX) > 0.05 || Math.abs(velY) > 0.05) {
        targetX += velX;
        targetY += velY;
        velX *= 0.92;
        velY *= 0.92;
      } else {
        velX = 0;
        velY = 0;
      }
    }

    const lerp = isDragging ? 0.5 : reduceMotion ? 1 : 0.14;
    camX += (targetX - camX) * lerp;
    camY += (targetY - camY) * lerp;

    if (Math.abs(targetX - camX) < 0.05) camX = targetX;
    if (Math.abs(targetY - camY) < 0.05) camY = targetY;

    cameraEl.style.transform = `translate3d(${camX.toFixed(2)}px, ${camY.toFixed(2)}px, 0)`;

    if (Math.hypot(camX - lastSyncX, camY - lastSyncY) > 44) {
      lastSyncX = camX;
      lastSyncY = camY;
      syncVisibleTiles();
      updateHud();
    } else if (Math.abs(targetX - camX) > 0.2 || Math.abs(targetY - camY) > 0.2) {
      updateHud();
    }

    requestAnimationFrame(tickCamera);
  }

  function resetToCenter() {
    velX = 0;
    velY = 0;
    targetX = 0;
    targetY = 0;
  }

  /* ---------------------------------------------------------------------
     Cross-Device 2D Panning (Mouse Drag, Touch Drag even starting on Hero background, Wheel, Keys)
     --------------------------------------------------------------------- */
  function isModalOrDrawerOpen() {
    return !$("[data-drawer-overlay]").hidden || !$("[data-lightbox]").hidden || !$("[data-menu]").hidden;
  }

  function initPanning() {
    // 1. Unified Pointer drag across desktop mouse, tablet & mobile touch
    viewport.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      // Allow dragging anywhere except interactive buttons/inputs/links
      if (e.target.closest("button, a, input, textarea, [data-tile-save], [data-tile-brief]")) return;

      activePointerId = e.pointerId;
      isDragging = true;
      dragMoved = false;
      velX = 0;
      velY = 0;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      viewport.classList.add("is-dragging");
    });

    window.addEventListener("pointermove", (e) => {
      if (!isDragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;

      const threshold = e.pointerType === "touch" ? 9 : 6;
      if (!dragMoved && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > threshold) {
        dragMoved = true;
      }

      targetX += dx;
      targetY += dy;
      velX = dx * 0.88;
      velY = dy * 0.88;
    }, { passive: true });

    const endDrag = (e) => {
      if (!isDragging) return;
      if (e && activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
      isDragging = false;
      activePointerId = null;
      viewport.classList.remove("is-dragging");
      setTimeout(() => { dragMoved = false; }, 50);
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);

    viewport.addEventListener("scroll", () => {
      if (viewport.scrollLeft !== 0) viewport.scrollLeft = 0;
      if (viewport.scrollTop !== 0) viewport.scrollTop = 0;
    });

    // 2. Wheel & 2D Trackpad omnidirectional scroll
    viewport.addEventListener("wheel", (e) => {
      if (isModalOrDrawerOpen()) return;
      e.preventDefault();
      velX = 0;
      velY = 0;
      const dx = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
      const dy = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY;
      targetX -= dx * 1.05;
      targetY -= dy * 1.05;
    }, { passive: false });

    // 3. Keyboard arrow keys + Home key
    window.addEventListener("keydown", (e) => {
      if (isModalOrDrawerOpen()) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      const step = e.shiftKey ? 340 : 180;
      if (e.key === "ArrowLeft") { e.preventDefault(); targetX += step; }
      else if (e.key === "ArrowRight") { e.preventDefault(); targetX -= step; }
      else if (e.key === "ArrowUp") { e.preventDefault(); targetY += step; }
      else if (e.key === "ArrowDown") { e.preventDefault(); targetY -= step; }
      else if (e.key === "Home") { e.preventDefault(); resetToCenter(); }
    });

    // 4. Back to center buttons
    $$("[data-reset-center]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeMobileMenu();
        closeDrawer();
        resetToCenter();
      });
    });

    // 5. Responsive resize & orientation change rebuild
    let resizeTimer = 0;
    let lastWidth = window.innerWidth;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (Math.abs(window.innerWidth - lastWidth) > 10 || !WORLD_W) {
          lastWidth = window.innerWidth;
          buildWorldLayout();
        } else {
          syncVisibleTiles();
        }
        updateHud();
      }, 150);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
  }

  /* ---------------------------------------------------------------------
     Category & Client Filtering (Synced between Hero Hub & Floating Top Dock)
     --------------------------------------------------------------------- */
  function applyFilters({ recenter = false } = {}) {
    activeItems = ORDERED_WORKS.filter(itemMatches);

    $$("[data-filter]").forEach((btn) => {
      const active = btn.dataset.filter === filterMode && !clientFilter;
      const selected = btn.dataset.filter === filterMode;
      btn.setAttribute("aria-selected", String(selected));
      btn.classList.toggle("is-active", active || selected);
    });

    $$("[data-filter-saved]").forEach((btn) => {
      btn.classList.toggle("is-active", filterMode === "saved");
    });

    $$("[data-client-chip]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.clientChip === clientFilter);
    });

    if (recenter) resetToCenter();
    buildWorldLayout();
  }

  function initFilters() {
    $$("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        filterMode = btn.dataset.filter;
        if (filterMode === "all") clientFilter = "";
        applyFilters();
      });
    });

    $$("[data-filter-saved]").forEach((btn) => {
      btn.addEventListener("click", () => {
        filterMode = filterMode === "saved" ? "all" : "saved";
        applyFilters();
      });
    });

    $$("[data-client-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.clientChip;
        clientFilter = clientFilter === key ? "" : key;
        applyFilters();
      });
    });
  }

  /* ---------------------------------------------------------------------
     Clients Roster Drawer Population
     --------------------------------------------------------------------- */
  function initClientsRoster() {
    const container = $("[data-clients-list]");
    if (!container) return;
    container.innerHTML = CLIENTS.map((c) => {
      const thumb = c.works[0]?.thumb || "";
      const countLabel = `${String(c.works.length).padStart(2, "0")} ${c.works.length === 1 ? "project" : "projects"}`;
      return `
        <button type="button" class="client-card" data-select-client="${escapeHtml(c.key)}">
          ${thumb ? `<div class="client-card__thumb"><img src="${thumb}" alt="" loading="lazy" /></div>` : ""}
          <div class="client-card__head">
            <span class="client-card__name">${escapeHtml(c.name)}</span>
          </div>
          <div class="client-card__foot mono">
            <span>${escapeHtml(c.sector)}</span>
            <b>${countLabel} →</b>
          </div>
        </button>
      `;
    }).join("");

    $$("[data-select-client]", container).forEach((btn) => {
      btn.addEventListener("click", () => {
        clientFilter = btn.dataset.selectClient;
        filterMode = "all";
        closeDrawer();
        applyFilters({ recenter: true });
      });
    });
  }

  /* ---------------------------------------------------------------------
     Slide-Over Drawers & Mobile Menu
     --------------------------------------------------------------------- */
  const drawerOverlay = $("[data-drawer-overlay]");
  const drawers = $$("[data-drawer]");
  const mobileMenu = $("[data-menu]");
  const burgerBtn = $("[data-menu-toggle]");

  function closeMobileMenu() {
    if (!mobileMenu || mobileMenu.hidden) return;
    mobileMenu.hidden = true;
    burgerBtn?.setAttribute("aria-expanded", "false");
    burgerBtn?.setAttribute("aria-label", "Open menu");
  }

  function openDrawer(name) {
    closeMobileMenu();
    ProjectModal.close();
    drawerOverlay.hidden = false;
    drawers.forEach((d) => {
      d.hidden = d.dataset.drawer !== name;
    });
    $$("[data-open-drawer]").forEach((btn) => {
      if (btn.classList.contains("topbar__link")) {
        btn.classList.toggle("is-active", btn.dataset.openDrawer === name);
      }
    });
    const activeDrawer = drawers.find((d) => d.dataset.drawer === name);
    if (activeDrawer && canHover) {
      const firstInput = $("input:not([type='hidden']), button[data-close-drawer]", activeDrawer);
      setTimeout(() => firstInput?.focus(), 60);
    }
  }

  function closeDrawer() {
    if (drawerOverlay.hidden) return;
    drawerOverlay.hidden = true;
    drawers.forEach((d) => (d.hidden = true));
    $$(".topbar__link").forEach((b) => b.classList.remove("is-active"));
  }

  function openBriefWithRef(work) {
    const refBox = $("[data-brief-ref]");
    const refTitle = $("[data-brief-ref-title]");
    const refInput = $("[data-brief-ref-input]");
    if (work && refBox && refTitle && refInput) {
      const label = `${work.title} (${work.client})`;
      refTitle.textContent = label;
      refInput.value = label;
      refBox.hidden = false;

      const form = $("[data-intake]");
      if (form) {
        const typeMap = { video: "Video Editing", reel: "Shorts / Reels", poster: "Posters & Thumbnails" };
        const targetVal = typeMap[work.kind];
        const boxes = $$("input[name='type']", form);
        if (!boxes.some((b) => b.checked) && targetVal) {
          const match = boxes.find((b) => b.value === targetVal);
          if (match) match.checked = true;
        }
      }
    }
    openDrawer("brief");
  }

  function initDrawers() {
    $$("[data-open-drawer]").forEach((btn) => {
      btn.addEventListener("click", () => openDrawer(btn.dataset.openDrawer));
    });
    $$("[data-close-drawer]").forEach((btn) => {
      btn.addEventListener("click", closeDrawer);
    });
    $("[data-brief-ref-clear]")?.addEventListener("click", () => {
      $("[data-brief-ref]").hidden = true;
      $("[data-brief-ref-input]").value = "";
    });

    burgerBtn?.addEventListener("click", () => {
      if (!mobileMenu.hidden) return closeMobileMenu();
      closeDrawer();
      mobileMenu.hidden = false;
      burgerBtn.setAttribute("aria-expanded", "true");
      burgerBtn.setAttribute("aria-label", "Close menu");
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!drawerOverlay.hidden) closeDrawer();
        if (!mobileMenu.hidden) closeMobileMenu();
      }
    });
  }

  /* ---------------------------------------------------------------------
     Contra-Style 2-Column Split-Pane Project Detail Modal (with Touch Swipe)
     --------------------------------------------------------------------- */
  const ProjectModal = (() => {
    const root = $("[data-lightbox]");
    const stage = $("[data-lb-stage]");
    const filmstrip = $("[data-lb-filmstrip]");
    const titleEl = $("[data-lb-title]");
    const metaEl = $("[data-lb-meta]");
    const tagsEl = $("[data-lb-tags]");
    const linkEl = $("[data-lb-link]");
    const countEl = $("[data-lb-count]");
    const saveBtn = $("[data-lb-save]");
    const briefBtn = $("[data-lb-brief]");

    let list = [];
    let idx = 0;
    let player = null;

    function destroyMedia() {
      try { player?.destroy(); } catch { /* ignore */ }
      player = null;
      stage.innerHTML = "";
    }

    function mountVideo(w, { autoplay = true } = {}) {
      const v = document.createElement("video");
      v.src = w.src;
      v.poster = w.thumb;
      v.playsInline = true;
      v.controls = true;
      if (w.orientation === "portrait") v.classList.add("is-portrait");
      stage.appendChild(v);

      if (window.Plyr) {
        player = new Plyr(v, {
          autoplay,
          ratio: w.orientation === "portrait" ? "9:16" : "16:9",
          controls: ["play-large", "play", "progress", "current-time", "mute", "volume", "fullscreen"],
          keyboard: { focused: true, global: false },
        });
        if (w.orientation === "portrait") player.elements.container.classList.add("is-portrait");
      } else if (autoplay) {
        v.play().catch(() => {});
      }
    }

    function renderFilmstrip() {
      if (!filmstrip) return;
      const total = list.length;
      const span = Math.min(total, 15);
      const start = Math.max(0, Math.min(idx - Math.floor(span / 2), total - span));
      const slice = [];
      for (let i = 0; i < span; i++) {
        const realIdx = start + i;
        slice.push({ item: list[realIdx], realIdx });
      }

      filmstrip.innerHTML = slice.map(({ item, realIdx }) => `
        <button type="button" class="film-thumb${realIdx === idx ? " is-active" : ""}" data-film-idx="${realIdx}" aria-label="${escapeHtml(item.title)}">
          <img src="${item.thumb}" alt="" loading="lazy" />
        </button>
      `).join("");

      $$("[data-film-idx]", filmstrip).forEach((btn) => {
        btn.addEventListener("click", () => {
          idx = +btn.dataset.filmIdx;
          render();
        });
      });
    }

    function render() {
      destroyMedia();
      const w = list[idx];
      if (!w) return;

      const label = FILTER_LABEL[w.tags[0]] || KIND_LABEL[w.kind];
      metaEl.textContent = `${label} · ${w.client}`;
      titleEl.textContent = w.title;

      const pillTags = [
        KIND_LABEL[w.kind] || "Creative",
        w.client,
        ...(w.tags.includes("editing") ? ["Post-Production"] : []),
        ...(w.tags.includes("shorts") ? ["Vertical 9:16"] : []),
        ...(w.tags.includes("posters") ? ["Visual Design"] : []),
      ];
      tagsEl.innerHTML = [...new Set(pillTags)].map((t) => `<span>${escapeHtml(t)}</span>`).join("");

      linkEl.hidden = !w.link;
      if (w.link) linkEl.href = w.link;

      countEl.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(list.length).padStart(2, "0")}`;
      saveBtn.classList.toggle("is-saved", savedIds.has(w.id));

      if (w.kind === "video") {
        mountVideo(w);
      } else if (w.kind === "reel") {
        const reelWrap = document.createElement("div");
        reelWrap.className = "reel-embed-wrap";
        reelWrap.innerHTML = `
          <div class="reel-embed-fallback">
            <img src="${w.thumb}" alt="${escapeHtml(w.title)}" />
            <a href="${w.link}" target="_blank" rel="noopener" class="btn btn--cta">Watch on Instagram ↗</a>
          </div>
          <iframe src="${w.embed}" title="${escapeHtml(w.title)} on Instagram" allow="autoplay; encrypted-media; picture-in-picture"></iframe>
        `;
        stage.appendChild(reelWrap);
      } else {
        const img = new Image();
        img.src = w.src;
        img.alt = `${w.title} — ${w.client}`;
        img.addEventListener("click", () => img.classList.toggle("is-zoomed"));
        stage.appendChild(img);
      }

      renderFilmstrip();
    }

    function go(step) {
      if (!list.length) return;
      idx = (idx + step + list.length) % list.length;
      render();
    }

    function open(items, startIndex = 0) {
      if (!items || !items.length) return;
      closeDrawer();
      closeMobileMenu();
      list = items;
      idx = startIndex;
      root.hidden = false;
      render();
    }

    function close() {
      if (root.hidden) return;
      destroyMedia();
      root.hidden = true;
    }

    $$("[data-lb-close]", root).forEach((el) => el.addEventListener("click", close));
    $("[data-lb-prev]", root)?.addEventListener("click", () => go(-1));
    $("[data-lb-next]", root)?.addEventListener("click", () => go(1));

    saveBtn?.addEventListener("click", () => {
      const w = list[idx];
      if (!w) return;
      toggleSaved(w.id);
      saveBtn.classList.toggle("is-saved", savedIds.has(w.id));
    });

    briefBtn?.addEventListener("click", () => {
      const w = list[idx];
      close();
      openBriefWithRef(w);
    });

    window.addEventListener("keydown", (e) => {
      if (root.hidden) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    });

    return { open, close };
  })();

  /* ---------------------------------------------------------------------
     Send Brief Intake Form
     --------------------------------------------------------------------- */
  function initForm() {
    const form = $("[data-intake]");
    if (!form) return;
    const status = $("[data-form-status]");
    const label = $("[data-submit-label]");

    const setStatus = (content, kind = "") => {
      status.className = `intake__status mono ${kind ? `is-${kind}` : ""}`;
      if (typeof content === "string") {
        status.textContent = content;
      } else {
        status.innerHTML = "";
        status.appendChild(content);
      }
    };

    form.addEventListener("input", (e) => e.target.closest(".field")?.classList.remove("is-invalid"));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = new FormData(form);
      const invalid = ["name", "email", "message"].filter((k) => {
        const el = form.elements[k];
        return !el.value.trim() || (k === "email" && !el.checkValidity());
      });
      invalid.forEach((k) => form.elements[k].closest(".field").classList.add("is-invalid"));
      if (invalid.length) {
        form.elements[invalid[0]].focus();
        return setStatus("Please enter your name, a valid email, and a short brief.", "error");
      }

      const payload = {
        name: data.get("name").trim(),
        email: data.get("email").trim(),
        projectType: data.getAll("type").join(", ") || "Not specified",
        budget: data.get("budget") || "Not specified",
        reference: (data.get("reference") || "").trim(),
        message: data.get("message").trim(),
      };

      const btn = form.querySelector("[type=submit]");
      btn.disabled = true;
      const originalLabel = label.textContent;
      label.textContent = "Sending…";
      setStatus(`Sending brief to ${CONFIG.email || "studiotimelinee@gmail.com"}…`);

      const endpoint = CONFIG.formEndpoint || `https://formsubmit.co/ajax/${CONFIG.email || "studiotimelinee@gmail.com"}`;
      const subject = `New Project Brief — ${payload.name} (${payload.projectType})`;
      const bodyLines = [
        `Name: ${payload.name}`,
        `Email: ${payload.email}`,
        `Project Type: ${payload.projectType}`,
        `Budget: ${payload.budget}`,
        ...(payload.reference ? [`Reference Piece: ${payload.reference}`] : []),
        "",
        "Brief:",
        payload.message,
      ];
      const bodyText = bodyLines.join("\n");

      try {
        const reqBody = {
          name: payload.name,
          email: payload.email,
          "Project Type": payload.projectType,
          Budget: payload.budget,
          Brief: payload.message,
          _subject: subject,
          _replyto: payload.email,
          _captcha: "false",
          _template: "table",
        };
        if (payload.reference) reqBody["Reference Piece"] = payload.reference;

        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(reqBody),
        });

        const resData = await res.json().catch(() => ({}));
        if (!res.ok || resData.success === false || resData.success === "false") {
          const msg = resData.message || "";
          if (msg.toLowerCase().includes("activation")) {
            setStatus("Activation required: please click 'Activate Form' in the email sent to studiotimelinee@gmail.com.", "error");
          } else {
            throw new Error(msg || `Submission failed (${res.status})`);
          }
        } else {
          form.reset();
          $("[data-brief-ref]").hidden = true;
          $("[data-brief-ref-input]").value = "";
          setStatus("Brief received! We'll reply within 24 hours.", "success");
        }
      } catch (err) {
        console.warn("Form submission fallback:", err);
        const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(CONFIG.email || "studiotimelinee@gmail.com")}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
        const fallbackSpan = document.createElement("span");
        fallbackSpan.innerHTML = `Could not send automatically. <a href="${gmailUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--blue);text-decoration:underline;">Send directly via Gmail ↗</a>`;
        setStatus(fallbackSpan, "error");
      } finally {
        btn.disabled = false;
        label.textContent = originalLabel;
      }
    });
  }

  /* ---------------------------------------------------------------------
     Preloader Intro
     --------------------------------------------------------------------- */
  function playIntro() {
    const loader = $(".loader");
    if (!loader) return;

    const finish = () => {
      loader.remove();
      if (hasGsap && !reduceMotion) {
        gsap.fromTo(
          cameraEl,
          { scale: 0.94, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.85, ease: "power3.out", clearProps: "scale,opacity" }
        );
      }
    };

    let seen = false;
    try {
      seen = !!sessionStorage.getItem("tl-canvas-intro");
      sessionStorage.setItem("tl-canvas-intro", "1");
    } catch { /* ignore */ }

    if (!hasGsap || reduceMotion || seen) return finish();

    const counter = $(".loader__count");
    const fill = $(".loader__fill");
    const head = $(".loader__head");
    const p = { v: 0 };

    gsap.timeline({ onComplete: finish })
      .to(p, {
        v: 1,
        duration: 1.1,
        ease: "power2.inOut",
        onUpdate: () => {
          if (counter) counter.textContent = timecode(p.v * 3);
          if (fill) fill.style.transform = `scaleX(${p.v})`;
          if (head) head.style.left = `${p.v * 100}%`;
        },
      })
      .to(loader, { opacity: 0, duration: 0.35, ease: "power2.out" });
  }

  /* ---------------------------------------------------------------------
     Boot
     --------------------------------------------------------------------- */
  bindConfig();
  initTheme();
  startClock();
  initFilters();
  initClientsRoster();
  initDrawers();
  initForm();
  buildWorldLayout();
  initPanning();
  updateHud();
  requestAnimationFrame(tickCamera);
  playIntro();
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => buildWorldLayout());
  }
})();
