// SPDX-License-Identifier: AGPL-3.0-only

interface IndexedRow {
  tr: HTMLTableRowElement;
  panel: string;
  size: string;
  resolution: string;
  hz: number;
  subtypes: string[];
  isSpeculative: boolean;
  priority: "normal" | "low";
  searchText: string;
}

interface PriorityBlock {
  labelEl: HTMLElement | null;
  tableWrap: HTMLElement;
  priority: "normal" | "low";
  rows: IndexedRow[];
}

interface SubSection {
  h2: HTMLHeadingElement;
  slug: string;
  size: string;
  resolution: string;
  panel: string;
  blocks: PriorityBlock[];
}

interface PanelGroup {
  h1: HTMLHeadingElement;
  slug: string;
  panel: string;
  introEls: HTMLElement[];
  sections: SubSection[];
}

function parseSubtypes(spec: string, panel: string): string[] {
  const s = spec.toUpperCase();
  const out: string[] = [];
  if (s.includes("MINILED")) out.push("MiniLED");
  if (/\bIPS\b/.test(s)) out.push("IPS");
  if (/\bVA\b/.test(s)) out.push("VA");
  if (panel === "OLED") {
    if (/\bQD\b/.test(s)) out.push("QD-OLED");
    if (/\bW\b/.test(s) || /\bWOLED\b/.test(s)) out.push("WOLED");
  }
  return out;
}

const PANEL_SUBTYPES: Record<string, readonly string[]> = {
  LCD: ["IPS", "VA", "MiniLED"],
  OLED: ["QD-OLED", "WOLED"],
};

function hasOption(select: HTMLSelectElement, value: string): boolean {
  return Array.from(select.options).some(
    (opt) => opt.value === value && !opt.disabled
  );
}

function parseHz(spec: string): number {
  const m = spec.match(/(\d+)\s*hz/i);
  return m ? Number.parseInt(m[1], 10) : 0;
}

function initMonitorFilter() {
  const filterRootEl = document.getElementById("monitor-filter");
  const emptyStateEl = document.getElementById("mf-empty");
  const proseEl = document.querySelector<HTMLElement>(".prose");
  if (!filterRootEl || !emptyStateEl || !proseEl) return;

  const filterRoot: HTMLElement = filterRootEl;
  const emptyEl: HTMLElement = emptyStateEl;
  const prose: HTMLElement = proseEl;

  const firstH1 = prose.querySelector("h1");
  if (firstH1) {
    prose.insertBefore(filterRoot, firstH1);
    prose.insertBefore(emptyEl, firstH1);
  }

  const groups: PanelGroup[] = [];
  const allRows: IndexedRow[] = [];
  const sizesSet = new Set<string>();
  const resSet = new Set<string>();

  let currentGroup: PanelGroup | null = null;
  let currentSection: SubSection | null = null;
  let pendingPriorityEl: HTMLElement | null = null;
  let pendingPriority: "normal" | "low" = "normal";

  const children = Array.from(prose.children) as HTMLElement[];
  for (const el of children) {
    if (el === filterRoot || el === emptyEl) continue;

    if (el.tagName === "H1") {
      const panel = (el.textContent ?? "").replace(/#\s*$/, "").trim().toUpperCase();
      currentGroup = {
        h1: el as HTMLHeadingElement,
        slug: el.id,
        panel,
        introEls: [],
        sections: [],
      };
      groups.push(currentGroup);
      currentSection = null;
      pendingPriorityEl = null;
      continue;
    }

    if (!currentGroup) continue;

    if (el.tagName === "H2") {
      const text = (el.textContent ?? "").replace(/#\s*$/, "").trim();
      const sizeMatch = text.match(/(\d+(?:\.\d+)?)(?:["”″])/);
      const resMatch = text.match(/(\d{3,4}x\d{3,4})/i);
      const size = sizeMatch ? `${sizeMatch[1]}"` : "";
      const resolution = resMatch ? resMatch[1].toLowerCase() : "";
      if (size) sizesSet.add(size);
      if (resolution) resSet.add(resolution);

      currentSection = {
        h2: el as HTMLHeadingElement,
        slug: el.id,
        size,
        resolution,
        panel: currentGroup.panel,
        blocks: [],
      };
      currentGroup.sections.push(currentSection);
      pendingPriorityEl = null;
      pendingPriority = "normal";
      continue;
    }

    if (!currentSection) {
      currentGroup.introEls.push(el);
      continue;
    }

    if (el.tagName === "P") {
      const txt = (el.textContent ?? "").trim().toLowerCase();
      if (txt === "normal priority" || txt === "low priority") {
        pendingPriorityEl = el;
        pendingPriority = txt.startsWith("low") ? "low" : "normal";
        el.classList.add("priority-label");
        if (pendingPriority === "low") {
          el.classList.add("priority-label--low");
        }
        continue;
      }
    }

    if (el.classList.contains("table-wrap")) {
      const rows: IndexedRow[] = [];
      const trs = Array.from(el.querySelectorAll<HTMLTableRowElement>("tbody tr"));
      for (const tr of trs) {
        const cells = Array.from(tr.querySelectorAll("td"));
        const brand = (cells[0]?.textContent ?? "").trim();
        const model = (cells[1]?.textContent ?? "").trim();
        const spec = (cells[2]?.textContent ?? "").trim();
        const reviews = (cells[3]?.textContent ?? "").trim();
        const note = (cells[4]?.textContent ?? "").trim();

        const isSpeculative = /^speculative\b/i.test(reviews);
        const hz = parseHz(spec);
        const subtypes = parseSubtypes(spec, currentGroup.panel);
        const searchText = [
          brand,
          model,
          spec,
          reviews,
          note,
          currentSection.size,
          currentSection.resolution,
          currentGroup.panel,
          subtypes.join(" "),
        ]
          .join(" ")
          .toLowerCase();

        const row: IndexedRow = {
          tr,
          panel: currentGroup.panel,
          size: currentSection.size,
          resolution: currentSection.resolution,
          hz,
          subtypes,
          isSpeculative,
          priority: pendingPriority,
          searchText,
        };
        rows.push(row);
        allRows.push(row);
      }

      currentSection.blocks.push({
        labelEl: pendingPriorityEl,
        tableWrap: el,
        priority: pendingPriority,
        rows,
      });
      pendingPriorityEl = null;
      pendingPriority = "normal";
    }
  }

  if (allRows.length === 0) return;

  // Populate dynamic Size and Resolution selects
  const sizeSelect = document.getElementById("mf-size") as HTMLSelectElement;
  const resSelect = document.getElementById("mf-res") as HTMLSelectElement;
  const subtypeSelect = document.getElementById("mf-subtype") as HTMLSelectElement;
  const hzSelect = document.getElementById("mf-hz") as HTMLSelectElement;
  const searchInput = document.getElementById("mf-search") as HTMLInputElement;
  const searchClear = document.getElementById("mf-search-clear") as HTMLButtonElement;
  const reviewedCheck = document.getElementById("mf-reviewed") as HTMLInputElement;
  const normalCheck = document.getElementById("mf-normal") as HTMLInputElement;
  const statusEl = document.getElementById("mf-status") as HTMLElement;
  const resetBtn = document.getElementById("mf-reset") as HTMLButtonElement;
  const emptyResetBtn = document.getElementById("mf-empty-reset") as HTMLButtonElement;
  const panelBtns = Array.from(
    filterRoot.querySelectorAll<HTMLButtonElement>(".mf-seg-btn[data-panel]")
  );
  const viewBtns = Array.from(
    filterRoot.querySelectorAll<HTMLButtonElement>(".mf-seg-btn[data-view]")
  );
  const VIEW_STORAGE_KEY = "drake-table-view";

  Array.from(sizesSet)
    .sort((a, b) => Number.parseFloat(a) - Number.parseFloat(b))
    .forEach((sz) => {
      const opt = document.createElement("option");
      opt.value = sz;
      opt.textContent = sz;
      sizeSelect.appendChild(opt);
    });

  Array.from(resSet)
    .sort((a, b) => {
      const [aw, ah] = a.split("x").map(Number);
      const [bw, bh] = b.split("x").map(Number);
      return aw * ah - bw * bh;
    })
    .forEach((res) => {
      const opt = document.createElement("option");
      opt.value = res;
      opt.textContent = res;
      resSelect.appendChild(opt);
    });

  let activePanel = "all";
  let activeView: "table" | "cards" = "table";
  let viewExplicit = false;

  function syncSubtypeOptions(panel: string) {
    const allowed = PANEL_SUBTYPES[panel];
    Array.from(subtypeSelect.options).forEach((opt) => {
      if (!opt.value) return;
      const incompatible = Boolean(allowed && !allowed.includes(opt.value));
      opt.disabled = incompatible;
      opt.hidden = incompatible;
    });
    if (subtypeSelect.value && !hasOption(subtypeSelect, subtypeSelect.value)) {
      subtypeSelect.value = "";
    }
  }

  function setPanel(value: string) {
    activePanel = value;
    panelBtns.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.panel === activePanel));
    });
    syncSubtypeOptions(activePanel);
  }

  function setView(value: "table" | "cards", persist = false) {
    activeView = value;
    prose.dataset.tableView = value;
    viewBtns.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.view === value));
    });
    if (persist) {
      viewExplicit = true;
      try {
        localStorage.setItem(VIEW_STORAGE_KEY, value);
      } catch (_) {}
    }
    window.dispatchEvent(new Event("drake:table-layout-change"));
  }

  function setTocDimmed(slug: string, dimmed: boolean) {
    if (!slug) return;
    document
      .querySelectorAll<HTMLAnchorElement>(`a[data-toc-slug="${CSS.escape(slug)}"]`)
      .forEach((link) => {
        link.parentElement?.classList.toggle("toc-item--dimmed", dimmed);
      });
  }

  function syncUrl() {
    const params = new URLSearchParams();
    const q = searchInput.value.trim();
    if (q) params.set("q", q);
    if (activePanel !== "all") params.set("panel", activePanel);
    if (subtypeSelect.value) params.set("sub", subtypeSelect.value);
    if (sizeSelect.value) {
      params.set("size", sizeSelect.value.replace(/["”″]/g, ""));
    }
    if (resSelect.value) params.set("res", resSelect.value);
    if (hzSelect.value && hzSelect.value !== "0") params.set("hz", hzSelect.value);
    if (reviewedCheck.checked) params.set("reviewed", "1");
    if (normalCheck.checked) params.set("normal", "1");
    if (viewExplicit) params.set("view", activeView);

    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", nextUrl);
  }

  function applyFilters(updateUrl = true) {
    const q = searchInput.value.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const subtype = subtypeSelect.value;
    const size = sizeSelect.value;
    const res = resSelect.value;
    const minHz = Number.parseInt(hzSelect.value, 10) || 0;
    const reviewedOnly = reviewedCheck.checked;
    const normalOnly = normalCheck.checked;

    const hasActiveFilter = Boolean(
      q ||
        activePanel !== "all" ||
        subtype ||
        size ||
        res ||
        minHz > 0 ||
        reviewedOnly ||
        normalOnly
    );

    searchClear.hidden = q.length === 0;
    resetBtn.hidden = !hasActiveFilter;

    let visibleCount = 0;

    for (const group of groups) {
      let groupVisible = 0;

      for (const section of group.sections) {
        let sectionVisible = 0;

        for (const block of section.blocks) {
          let blockVisible = 0;

          for (const row of block.rows) {
            let match = true;
            if (activePanel !== "all" && row.panel !== activePanel) match = false;
            if (match && subtype && !row.subtypes.includes(subtype)) match = false;
            if (match && size && row.size !== size) match = false;
            if (match && res && row.resolution !== res) match = false;
            if (match && minHz > 0 && row.hz < minHz) match = false;
            if (match && reviewedOnly && row.isSpeculative) match = false;
            if (match && normalOnly && row.priority === "low") match = false;
            if (match && tokens.length > 0) {
              for (const tok of tokens) {
                if (!row.searchText.includes(tok)) {
                  match = false;
                  break;
                }
              }
            }

            row.tr.classList.toggle("mf-hidden", !match);
            if (match) blockVisible += 1;
          }

          const hideBlock = blockVisible === 0;
          block.tableWrap.classList.toggle("mf-hidden", hideBlock);
          block.labelEl?.classList.toggle("mf-hidden", hideBlock);
          sectionVisible += blockVisible;
        }

        const hideSection = sectionVisible === 0;
        section.h2.classList.toggle("mf-hidden", hideSection);
        setTocDimmed(section.slug, hideSection);
        groupVisible += sectionVisible;
      }

      const hideGroup = groupVisible === 0;
      group.h1.classList.toggle("mf-hidden", hideGroup);
      group.introEls.forEach((el) => el.classList.toggle("mf-hidden", hideGroup));
      setTocDimmed(group.slug, hideGroup);
      visibleCount += groupVisible;
    }

    statusEl.textContent = hasActiveFilter
      ? `Showing ${visibleCount} of ${allRows.length} monitors`
      : `${allRows.length} monitors listed`;
    emptyEl.hidden = visibleCount > 0;

    if (updateUrl) syncUrl();
    window.dispatchEvent(new Event("drake:table-layout-change"));
  }

  function resetAll() {
    searchInput.value = "";
    setPanel("all");
    subtypeSelect.value = "";
    sizeSelect.value = "";
    resSelect.value = "";
    hzSelect.value = "0";
    reviewedCheck.checked = false;
    normalCheck.checked = false;
    applyFilters(true);
  }

  // Restore initial state from URL params (validated against available options)
  const initParams = new URLSearchParams(window.location.search);
  if (initParams.get("q")) searchInput.value = initParams.get("q") ?? "";
  const initPanel = initParams.get("panel");
  if (initPanel === "LCD" || initPanel === "OLED") setPanel(initPanel);
  const initSub = initParams.get("sub");
  if (initSub && hasOption(subtypeSelect, initSub)) {
    subtypeSelect.value = initSub;
  }
  const initSize = initParams.get("size");
  if (initSize) {
    const normalizedSize = `${initSize.replace(/["”″]/g, "")}"`;
    if (hasOption(sizeSelect, normalizedSize)) {
      sizeSelect.value = normalizedSize;
    }
  }
  const initRes = initParams.get("res");
  if (initRes) {
    const normalizedRes = initRes.toLowerCase();
    if (hasOption(resSelect, normalizedRes)) {
      resSelect.value = normalizedRes;
    }
  }
  const initHz = initParams.get("hz");
  if (initHz && hasOption(hzSelect, initHz)) {
    hzSelect.value = initHz;
  }
  if (initParams.get("reviewed") === "1") reviewedCheck.checked = true;
  if (initParams.get("normal") === "1") normalCheck.checked = true;

  const initViewParam = initParams.get("view");
  if (initViewParam === "table" || initViewParam === "cards") {
    viewExplicit = true;
    setView(initViewParam, false);
  } else {
    let savedView: string | null = null;
    try {
      savedView = localStorage.getItem(VIEW_STORAGE_KEY);
    } catch (_) {}
    if (savedView === "table" || savedView === "cards") {
      setView(savedView, false);
    } else {
      setView(
        window.matchMedia("(max-width: 640px)").matches ? "cards" : "table",
        false
      );
    }
  }

  // Bind events
  searchInput.addEventListener("input", () => applyFilters(true));
  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    searchInput.focus();
    applyFilters(true);
  });
  panelBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setPanel(btn.dataset.panel ?? "all");
      applyFilters(true);
    });
  });
  viewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.view === "cards" ? "cards" : "table";
      setView(next, true);
      syncUrl();
    });
  });
  subtypeSelect.addEventListener("change", () => applyFilters(true));
  sizeSelect.addEventListener("change", () => applyFilters(true));
  resSelect.addEventListener("change", () => applyFilters(true));
  hzSelect.addEventListener("change", () => applyFilters(true));
  reviewedCheck.addEventListener("change", () => applyFilters(true));
  normalCheck.addEventListener("change", () => applyFilters(true));
  resetBtn.addEventListener("click", resetAll);
  emptyResetBtn.addEventListener("click", resetAll);

  // `/` keyboard shortcut to focus search
  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  });

  filterRoot.hidden = false;
  applyFilters(false);
}

initMonitorFilter();
