(() => {
  "use strict";

  const AGGREGATE_KEY = "registerlens_anon_aggregates_v1";

  const STAGE_ORDER = ["high_register", "simplified_syntax", "low_register"];
  const STAGE_LABELS = {
    high_register: "Stage 1: Textbook Register",
    simplified_syntax: "Stage 2: Simplified Clauses",
    low_register: "Stage 3: Spoken Register"
  };

  const BUCKET_META = {
    mastered: { label: "Mastered (Stage 1)", code: "H", chipClass: "chip-h", fillClass: "fill-mastered" },
    syntax_load: { label: "Syntax Load (Stage 2)", code: "S", chipClass: "chip-s", fillClass: "fill-syntax" },
    register_mismatch: { label: "Register Mismatch (Stage 3)", code: "L", chipClass: "chip-l", fillClass: "fill-register" },
    conceptual_gap: { label: "Conceptual Gap", code: "Gap", chipClass: "chip-g", fillClass: "fill-gap" }
  };

  const STARTER_TEMPLATE = {
    pack_id: "kn-math-demo",
    title: "Custom Classroom Register Pack (Starter)",
    language_pair: "Formal Textbook -> Everyday Spoken",
    dir: "ltr",
    lang: "en",
    review_status: "draft_needs_review",
    status_label: "Draft: needs native review",
    items: [
      {
        item_id: "custom_01",
        concept: "two_step_subtract_then_divide",
        concept_label: "Two-step subtraction then equal division",
        stages: {
          high_register: "Of the 30 pencils procured for the workshop, 6 were reserved for instructors and the remainder distributed equally among 4 tables. How many pencils did each table receive?",
          simplified_syntax: "A workshop has 30 pencils. 6 pencils are kept aside for instructors. The remaining pencils are shared equally among 4 tables. How many pencils does each table get?",
          low_register: "There are 30 pencils. We keep 6 aside for the teachers. The rest get split evenly between 4 tables. How many pencils go on each table?"
        },
        english_gloss: "30 pencils minus 6 kept aside, then split evenly across 4 tables.",
        hint_only_scaffold: "First subtract 6 from 30 to find the leftover pencils. Then divide that leftover number by 4.",
        options: [
          { id: "A", text: "6", is_correct: true, distractor_tag: "none", note: "(30 - 6) / 4 = 6." },
          { id: "B", text: "24", is_correct: false, distractor_tag: "syntax_load", note: "Stopped after subtracting 6." },
          { id: "C", text: "9", is_correct: false, distractor_tag: "register_mismatch", note: "Added 6 instead of subtracting: (30 + 6) / 4 = 9." },
          { id: "D", text: "5", is_correct: false, distractor_tag: "arithmetic_slip", note: "Division slip on 24 / 4." }
        ]
      }
    ]
  };

  const state = {
    packRegistry: [],
    englishGlossEnabled: true,
    sessionAnonId: generateSessionId(),
    activePack: null,
    itemIndex: 0,
    stageIndex: 0,
    inHintRetry: false,
    itemLocked: false,
    currentItemRecord: null,
    results: [],
    validatedCustomPack: null
  };

  function generateSessionId() {
    const bytes = new Uint8Array(2);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      bytes[0] = Math.floor(Math.random() * 256);
      bytes[1] = Math.floor(Math.random() * 256);
    }
    const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    return "S-" + hex;
  }

  function todayIsoDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function loadAggregates() {
    const empty = { mastered: 0, syntax_load: 0, register_mismatch: 0, conceptual_gap: 0 };
    try {
      const raw = localStorage.getItem(AGGREGATE_KEY);
      if (!raw) return empty;
      const parsed = JSON.parse(raw);
      return {
        mastered: Number(parsed.mastered) || 0,
        syntax_load: Number(parsed.syntax_load) || 0,
        register_mismatch: Number(parsed.register_mismatch) || 0,
        conceptual_gap: Number(parsed.conceptual_gap) || 0
      };
    } catch {
      return empty;
    }
  }

  function saveAggregateIncrement(bucket) {
    try {
      const agg = loadAggregates();
      if (Object.prototype.hasOwnProperty.call(agg, bucket)) {
        agg[bucket] += 1;
        localStorage.setItem(AGGREGATE_KEY, JSON.stringify(agg));
      }
    } catch {
      // Ignore storage quota or private-mode restrictions
    }
    updateHomeAggregateDisplay();
  }

  function clearAggregates() {
    try {
      localStorage.removeItem(AGGREGATE_KEY);
    } catch {
      // Ignore
    }
    updateHomeAggregateDisplay();
    renderSummaryAggregates();
  }

  function updateHomeAggregateDisplay() {
    const agg = loadAggregates();
    const total = agg.mastered + agg.syntax_load + agg.register_mismatch + agg.conceptual_gap;
    const el = document.getElementById("home-aggregate-count");
    if (el) {
      el.textContent = `${total} item${total === 1 ? "" : "s"} logged on this device`;
    }
  }

  function showView(viewId) {
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    const target = document.getElementById(viewId);
    if (target) target.classList.add("active");
    window.scrollTo(0, 0);
  }

  // Service Worker registration and offline status chip
  function initOfflineStatus() {
    const chip = document.getElementById("offline-status-chip");
    const updateOnlineBadge = (cached) => {
      if (!chip) return;
      if (!navigator.onLine) {
        chip.textContent = "Zero-Data / Offline Active";
        chip.classList.add("offline-mode");
      } else if (cached) {
        chip.textContent = "Zero-Data / Offline Ready";
        chip.classList.remove("offline-mode");
      } else {
        chip.textContent = "Zero-Data / Local Mode";
        chip.classList.remove("offline-mode");
      }
    };

    window.addEventListener("online", () => updateOnlineBadge(true));
    window.addEventListener("offline", () => updateOnlineBadge(true));

    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("./sw.js").then(() => {
        return navigator.serviceWorker.ready;
      }).then(() => {
        updateOnlineBadge(true);
      }).catch(() => {
        updateOnlineBadge(false);
      });
    } else {
      updateOnlineBadge(false);
    }
  }

  // Pack Loader
  async function loadPackRegistry() {
    const grid = document.getElementById("pack-grid");
    try {
      const res = await fetch("./packs/index.json");
      if (!res.ok) throw new Error("Failed to fetch pack registry");
      const data = await res.json();
      state.packRegistry = Array.isArray(data.packs) ? data.packs : [];
      renderPackGrid();
    } catch (err) {
      grid.innerHTML = `<div class="val-fail">Could not load <code>packs/index.json</code>. If opening directly via <code>file://</code>, serve the folder over HTTP (e.g. GitHub Pages, Vercel, or <code>python3 -m http.server</code>) so JSON packs and the Service Worker load properly.</div>`;
    }
  }

  function renderPackGrid() {
    const grid = document.getElementById("pack-grid");
    grid.innerHTML = "";
    state.packRegistry.forEach(meta => {
      const card = document.createElement("article");
      card.className = "pack-card";

      const badgeClass = meta.review_status === "pilot_ready" ? "badge-ready" : "badge-draft";
      const dirLabel = (meta.dir || "ltr").toUpperCase();

      card.innerHTML = `
        <div class="pack-card-top">
          <div class="pack-badges">
            <span class="badge ${badgeClass}">${escapeHtml(meta.status_label || meta.review_status)}</span>
            <span class="badge badge-dir">${escapeHtml(dirLabel)}</span>
          </div>
          <h3 class="pack-title">${escapeHtml(meta.title)}</h3>
          <p class="pack-pair">${escapeHtml(meta.language_pair)}</p>
          <p class="pack-summary">${escapeHtml(meta.summary || "")}</p>
        </div>
        <div class="pack-card-footer">
          <span class="pack-count">${meta.item_count} items</span>
          <button type="button" class="btn btn-primary btn-sm" data-launch-pack="${escapeHtml(meta.file)}">Start Diagnostic</button>
        </div>
      `;
      grid.appendChild(card);
    });

    grid.querySelectorAll("[data-launch-pack]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const filePath = btn.getAttribute("data-launch-pack");
        try {
          const res = await fetch("./" + filePath);
          if (!res.ok) throw new Error("Unable to load pack file");
          const pack = await res.json();
          startSession(pack);
        } catch {
          alert("Could not load that pack file. Check network or offline cache.");
        }
      });
    });
  }

  // Diagnostic State Machine
  function startSession(pack) {
    state.activePack = pack;
    state.sessionAnonId = generateSessionId();
    state.itemIndex = 0;
    state.results = [];
    initCurrentItem();
    showView("view-runner");
  }

  function initCurrentItem() {
    const item = state.activePack.items[state.itemIndex];
    state.stageIndex = 0;
    state.inHintRetry = false;
    state.itemLocked = false;
    state.currentItemRecord = {
      session_anon_id: state.sessionAnonId,
      pack_id: state.activePack.pack_id,
      timestamp_date: todayIsoDate(),
      item_id: item.item_id,
      concept: item.concept,
      concept_label: item.concept_label || item.concept,
      stage_resolved: "unresolved",
      bucket: "conceptual_gap",
      s1_distractor_tag: "none",
      unsure_clicked: false,
      recovered_with_hint: false
    };
    clearFeedback();
    renderRunnerItem();
  }

  function renderRunnerItem() {
    const pack = state.activePack;
    const item = pack.items[state.itemIndex];
    const total = pack.items.length;
    const stageKey = STAGE_ORDER[state.stageIndex];
    const isRtl = pack.dir === "rtl";

    document.getElementById("runner-pack-title").textContent = pack.title;
    document.getElementById("runner-progress-label").textContent = `Item ${state.itemIndex + 1} of ${total}`;

    const pct = Math.round(((state.itemIndex + (state.itemLocked ? 1 : 0)) / total) * 100);
    document.getElementById("runner-progress-fill").style.width = `${pct}%`;
    document.getElementById("runner-progress-bar-wrap").setAttribute("aria-valuenow", String(pct));

    // Tier strip highlight
    [1, 2, 3].forEach((num, idx) => {
      const stepEl = document.getElementById(`tier-step-${num}`);
      stepEl.classList.remove("active", "passed");
      if (idx === state.stageIndex) stepEl.classList.add("active");
      else if (idx < state.stageIndex) stepEl.classList.add("passed");
    });

    document.getElementById("runner-stage-badge").textContent = state.inHintRetry
      ? "Hint Scaffold Retry (No Final Answer)"
      : STAGE_LABELS[stageKey];
    document.getElementById("runner-concept-label").textContent = item.concept_label || item.concept;

    // Prompt text with automatic RTL switching
    const promptContainer = document.getElementById("runner-prompt-container");
    promptContainer.setAttribute("dir", isRtl ? "rtl" : "ltr");
    if (pack.lang) promptContainer.setAttribute("lang", pack.lang);
    document.getElementById("runner-prompt-text").textContent = item.stages[stageKey];

    // English gloss toggle
    const glossPanel = document.getElementById("runner-gloss-panel");
    const glossText = document.getElementById("runner-gloss-text");
    if (state.englishGlossEnabled && item.english_gloss) {
      glossPanel.classList.remove("hidden");
      glossText.textContent = item.english_gloss;
    } else {
      glossPanel.classList.add("hidden");
    }

    // Hint box
    const hintBox = document.getElementById("runner-hint-box");
    const hintText = document.getElementById("runner-hint-text");
    if (state.inHintRetry) {
      hintBox.classList.remove("hidden");
      hintText.textContent = item.hint_only_scaffold;
    } else {
      hintBox.classList.add("hidden");
    }

    // Options
    const optionsWrap = document.getElementById("runner-options");
    optionsWrap.setAttribute("dir", isRtl ? "rtl" : "ltr");
    optionsWrap.innerHTML = "";
    item.options.forEach(opt => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.disabled = state.itemLocked;
      btn.innerHTML = `
        <span class="option-key">${escapeHtml(opt.id)}</span>
        <span class="option-label">${escapeHtml(opt.text)}</span>
      `;
      btn.addEventListener("click", () => handleOptionSelect(opt, btn));
      optionsWrap.appendChild(btn);
    });

    // Unsure & Next buttons
    const unsureBtn = document.getElementById("btn-unsure-wording");
    const nextBtn = document.getElementById("btn-next-item");
    if (state.itemLocked) {
      unsureBtn.classList.add("hidden");
      nextBtn.classList.remove("hidden");
      nextBtn.textContent = state.itemIndex + 1 < total ? "Continue to Next Item →" : "View Diagnostic Summary →";
    } else {
      unsureBtn.classList.toggle("hidden", state.inHintRetry);
      nextBtn.classList.add("hidden");
    }
  }

  function showFeedback(message, isPositive) {
    const banner = document.getElementById("runner-feedback");
    banner.textContent = message;
    banner.classList.remove("hidden", "positive");
    if (isPositive) banner.classList.add("positive");
  }

  function clearFeedback() {
    const banner = document.getElementById("runner-feedback");
    banner.textContent = "";
    banner.classList.add("hidden");
    banner.classList.remove("positive");
  }

  function handleOptionSelect(option, btnEl) {
    if (state.itemLocked) return;
    const stageKey = STAGE_ORDER[state.stageIndex];
    const rec = state.currentItemRecord;

    if (state.inHintRetry) {
      // Final retry after conceptual_gap + hint_only_scaffold
      rec.recovered_with_hint = Boolean(option.is_correct);
      state.itemLocked = true;
      btnEl.classList.add(option.is_correct ? "selected-correct" : "selected-neutral");
      if (option.is_correct) {
        showFeedback("Nice work applying the procedural hint. Logged as concept gap with hint recovery.", true);
      } else {
        showFeedback("Recorded for teacher follow-up. Ready to move to the next item.", false);
      }
      finalizeCurrentItem();
      renderRunnerItem();
      return;
    }

    if (option.is_correct) {
      rec.stage_resolved = stageKey;
      state.itemLocked = true;
      btnEl.classList.add("selected-correct");

      if (stageKey === "high_register") {
        rec.bucket = "mastered";
        finalizeCurrentItem();
        // Stage 1 correct advances directly
        advanceToNextItem();
        return;
      } else if (stageKey === "simplified_syntax") {
        rec.bucket = "syntax_load";
        showFeedback("Got it. Likely clause/parsing load rather than missing math.", true);
        finalizeCurrentItem();
        renderRunnerItem();
        return;
      } else {
        rec.bucket = "register_mismatch";
        showFeedback("Got it. Likely H-L vocabulary/register mismatch; the math concept is understood.", true);
        finalizeCurrentItem();
        renderRunnerItem();
        return;
      }
    }

    // Incorrect response: never show answer, never red-X shame
    if (stageKey === "high_register") {
      rec.s1_distractor_tag = option.distractor_tag || "conceptual_gap";
    }
    stepDownStage();
  }

  function handleUnsureClick() {
    if (state.itemLocked || state.inHintRetry) return;
    const stageKey = STAGE_ORDER[state.stageIndex];
    const rec = state.currentItemRecord;
    rec.unsure_clicked = true;
    if (stageKey === "high_register" && rec.s1_distractor_tag === "none") {
      rec.s1_distractor_tag = "unsure_wording";
    }
    stepDownStage();
  }

  function stepDownStage() {
    if (state.stageIndex < 2) {
      state.stageIndex += 1;
      const msg = state.stageIndex === 1
        ? "Let's look at the wording in shorter sentences."
        : "Let's look at the wording in everyday spoken language.";
      showFeedback(msg, false);
      renderRunnerItem();
    } else {
      // Stage 3 missed or unsure -> log conceptual_gap and reveal hint_only_scaffold for 1 retry
      state.currentItemRecord.bucket = "conceptual_gap";
      state.currentItemRecord.stage_resolved = "unresolved";
      state.inHintRetry = true;
      showFeedback("Let's use a step-by-step procedural nudge and try once more.", false);
      renderRunnerItem();
    }
  }

  function finalizeCurrentItem() {
    state.results.push({ ...state.currentItemRecord });
    saveAggregateIncrement(state.currentItemRecord.bucket);
  }

  function advanceToNextItem() {
    if (state.itemIndex + 1 < state.activePack.items.length) {
      state.itemIndex += 1;
      initCurrentItem();
    } else {
      renderSummaryView();
      showView("view-summary");
    }
  }

  // Summary View & CSV Export
  function renderSummaryView() {
    const total = state.results.length;
    const pack = state.activePack;
    document.getElementById("summary-subtitle").textContent =
      `Pack: ${pack.title} | Session ID: ${state.sessionAnonId} | Date: ${todayIsoDate()} | ${total} items completed`;

    const counts = { mastered: 0, syntax_load: 0, register_mismatch: 0, conceptual_gap: 0 };
    state.results.forEach(r => {
      if (Object.prototype.hasOwnProperty.call(counts, r.bucket)) counts[r.bucket] += 1;
    });

    const barsWrap = document.getElementById("summary-bars");
    barsWrap.innerHTML = "";
    Object.keys(BUCKET_META).forEach(key => {
      const meta = BUCKET_META[key];
      const count = counts[key];
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      const row = document.createElement("div");
      row.innerHTML = `
        <div class="bar-row-head">
          <span>${meta.label}</span>
          <strong>${count} (${pct}%)</strong>
        </div>
        <div class="bar-track">
          <div class="bar-fill ${meta.fillClass}" style="width: ${pct}%"></div>
        </div>
      `;
      barsWrap.appendChild(row);
    });

    renderSummaryAggregates();

    const tbody = document.getElementById("summary-matrix-body");
    tbody.innerHTML = "";
    state.results.forEach(r => {
      const meta = BUCKET_META[r.bucket];
      const tr = document.createElement("tr");
      const hintCell = r.bucket === "conceptual_gap"
        ? (r.recovered_with_hint ? "Recovered" : "Needs scaffold")
        : "N/A";
      tr.innerHTML = `
        <td><code>${escapeHtml(r.item_id)}</code></td>
        <td>${escapeHtml(r.concept_label)}</td>
        <td><span class="code-chip ${meta.chipClass}">${meta.code}</span></td>
        <td>${escapeHtml(r.bucket)}</td>
        <td><code>${escapeHtml(r.s1_distractor_tag)}</code></td>
        <td>${r.unsure_clicked ? "Yes" : "No"}</td>
        <td>${hintCell}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderSummaryAggregates() {
    const agg = loadAggregates();
    const wrap = document.getElementById("summary-aggregates");
    if (!wrap) return;
    wrap.innerHTML = Object.keys(BUCKET_META).map(key => `
      <div class="agg-cell">
        <div class="agg-num">${agg[key]}</div>
        <div class="agg-label">${BUCKET_META[key].label}</div>
      </div>
    `).join("");
  }

  function downloadAnonymousCsv() {
    const headers = [
      "session_anon_id",
      "pack_id",
      "timestamp_date",
      "item_id",
      "concept",
      "stage_resolved",
      "bucket",
      "s1_distractor_tag",
      "unsure_clicked",
      "recovered_with_hint"
    ];

    const rows = state.results.map(r => [
      r.session_anon_id,
      r.pack_id,
      r.timestamp_date,
      r.item_id,
      r.concept,
      r.stage_resolved,
      r.bucket,
      r.s1_distractor_tag,
      String(Boolean(r.unsure_clicked)),
      String(Boolean(r.recovered_with_hint))
    ].map(csvEscape).join(","));

    const csvText = [headers.join(","), ...rows].join("\n") + "\n";
    const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `registerlens_${state.activePack.pack_id}_${state.sessionAnonId}_${todayIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function csvEscape(val) {
    const s = String(val ?? "");
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function resetSession() {
    state.sessionAnonId = generateSessionId();
    state.results = [];
    state.itemIndex = 0;
    state.stageIndex = 0;
    state.inHintRetry = false;
    state.itemLocked = false;
    state.currentItemRecord = null;
    if (state.activePack) {
      initCurrentItem();
      showView("view-runner");
    } else {
      showView("view-home");
    }
  }

  // Community Pack Previewer & Validator
  function validateCustomPack(rawText) {
    const errors = [];
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      return { valid: false, errors: ["Invalid JSON syntax: " + e.message], pack: null };
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { valid: false, errors: ["Root value must be a JSON object."], pack: null };
    }

    if (typeof parsed.pack_id !== "string" || !parsed.pack_id.trim()) {
      errors.push("Missing required string key: pack_id");
    }
    if (parsed.dir !== "ltr" && parsed.dir !== "rtl") {
      errors.push('Key "dir" must be either "ltr" or "rtl".');
    }
    if (!Array.isArray(parsed.items) || parsed.items.length === 0) {
      errors.push('Key "items" must be a non-empty array.');
    } else {
      parsed.items.forEach((item, idx) => {
        const prefix = `Item #${idx + 1}`;
        if (!item || typeof item !== "object") {
          errors.push(`${prefix}: must be an object.`);
          return;
        }
        if (!item.item_id) errors.push(`${prefix}: missing item_id.`);
        if (!item.concept) errors.push(`${prefix}: missing concept.`);
        if (!item.hint_only_scaffold) errors.push(`${prefix}: missing hint_only_scaffold.`);

        if (!item.stages || typeof item.stages !== "object") {
          errors.push(`${prefix}: missing stages object.`);
        } else {
          STAGE_ORDER.forEach(st => {
            if (typeof item.stages[st] !== "string" || !item.stages[st].trim()) {
              errors.push(`${prefix}: missing stages.${st}.`);
            }
          });
        }

        if (!Array.isArray(item.options) || item.options.length !== 4) {
          errors.push(`${prefix}: options must contain exactly 4 choices.`);
        } else {
          const correctCount = item.options.filter(o => o && o.is_correct === true).length;
          if (correctCount !== 1) {
            errors.push(`${prefix}: options must have exactly 1 choice with is_correct: true (found ${correctCount}).`);
          }
          item.options.forEach((o, oIdx) => {
            if (!o || !o.id || !o.text) {
              errors.push(`${prefix} option #${oIdx + 1}: requires id and text.`);
            }
          });
        }
      });
    }

    if (errors.length === 0) {
      if (!parsed.title) parsed.title = parsed.pack_id;
    }

    return { valid: errors.length === 0, errors, pack: errors.length === 0 ? parsed : null };
  }

  function runPreviewerValidation() {
    const textarea = document.getElementById("pack-json-textarea");
    const output = document.getElementById("validation-output");
    const launchBtn = document.getElementById("btn-launch-custom-pack");

    const check = validateCustomPack(textarea.value);
    if (check.valid) {
      state.validatedCustomPack = check.pack;
      launchBtn.disabled = false;
      output.innerHTML = `
        <div class="val-pass">
          <strong>Valid pack ready to launch.</strong><br>
          ID: <code>${escapeHtml(check.pack.pack_id)}</code> | Direction: <code>${escapeHtml(check.pack.dir.toUpperCase())}</code> | Items: <strong>${check.pack.items.length}</strong>
        </div>
      `;
    } else {
      state.validatedCustomPack = null;
      launchBtn.disabled = true;
      output.innerHTML = `
        <div class="val-fail">
          <strong>Validation failed (${check.errors.length} issue${check.errors.length === 1 ? "" : "s"}):</strong>
          <ul>${check.errors.map(e => `<li>${escapeHtml(e)}</li>`).join("")}</ul>
        </div>
      `;
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Event Wiring
  function bindEvents() {
    document.getElementById("btn-go-home").addEventListener("click", () => showView("view-home"));
    document.getElementById("btn-exit-runner").addEventListener("click", () => showView("view-home"));
    document.getElementById("btn-summary-home").addEventListener("click", () => showView("view-home"));
    document.getElementById("btn-previewer-home").addEventListener("click", () => showView("view-home"));

    document.getElementById("btn-open-previewer").addEventListener("click", () => showView("view-previewer"));
    document.getElementById("btn-home-to-previewer").addEventListener("click", () => showView("view-previewer"));

    // Gloss toggles synced between Home and Runner
    const homeGloss = document.getElementById("toggle-english-gloss");
    const runnerGloss = document.getElementById("runner-gloss-toggle");
    const syncGloss = (val) => {
      state.englishGlossEnabled = val;
      homeGloss.checked = val;
      runnerGloss.checked = val;
      if (state.activePack && document.getElementById("view-runner").classList.contains("active")) {
        renderRunnerItem();
      }
    };
    homeGloss.addEventListener("change", () => syncGloss(homeGloss.checked));
    runnerGloss.addEventListener("change", () => syncGloss(runnerGloss.checked));

    // Runner actions
    document.getElementById("btn-unsure-wording").addEventListener("click", handleUnsureClick);
    document.getElementById("btn-next-item").addEventListener("click", advanceToNextItem);

    // Summary actions
    document.getElementById("btn-download-csv").addEventListener("click", downloadAnonymousCsv);
    document.getElementById("btn-reset-session").addEventListener("click", resetSession);
    document.getElementById("btn-clear-aggregates").addEventListener("click", clearAggregates);

    // Previewer actions
    document.getElementById("btn-load-template").addEventListener("click", () => {
      document.getElementById("pack-json-textarea").value = JSON.stringify(STARTER_TEMPLATE, null, 2);
      runPreviewerValidation();
    });

    document.getElementById("btn-copy-template").addEventListener("click", async () => {
      const text = JSON.stringify(STARTER_TEMPLATE, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        document.getElementById("btn-copy-template").textContent = "Copied";
        setTimeout(() => {
          document.getElementById("btn-copy-template").textContent = "Copy Template";
        }, 1500);
      } catch {
        document.getElementById("pack-json-textarea").value = text;
        document.getElementById("pack-json-textarea").select();
      }
    });

    document.getElementById("pack-file-input").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        document.getElementById("pack-json-textarea").value = String(reader.result || "");
        runPreviewerValidation();
      };
      reader.readAsText(file);
    });

    document.getElementById("btn-validate-pack").addEventListener("click", runPreviewerValidation);
    document.getElementById("btn-launch-custom-pack").addEventListener("click", () => {
      if (state.validatedCustomPack) {
        startSession(state.validatedCustomPack);
      }
    });

    // How It Works Modal
    const howModal = document.getElementById("modal-how");
    document.getElementById("btn-open-how").addEventListener("click", () => howModal.classList.remove("hidden"));
    document.querySelectorAll("[data-close-modal='modal-how']").forEach(btn => {
      btn.addEventListener("click", () => howModal.classList.add("hidden"));
    });
    howModal.addEventListener("click", (e) => {
      if (e.target === howModal) howModal.classList.add("hidden");
    });

    // Evidence, Privacy & Limits Drawer
    const drawer = document.getElementById("drawer-evidence");
    document.getElementById("btn-open-evidence").addEventListener("click", () => drawer.classList.remove("hidden"));
    document.getElementById("btn-close-evidence").addEventListener("click", () => drawer.classList.add("hidden"));
    drawer.addEventListener("click", (e) => {
      if (e.target === drawer) drawer.classList.add("hidden");
    });

    document.querySelectorAll(".drawer-tabs .tab-btn").forEach(tabBtn => {
      tabBtn.addEventListener("click", () => {
        const targetId = tabBtn.getAttribute("data-tab");
        document.querySelectorAll(".drawer-tabs .tab-btn").forEach(b => {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        document.querySelectorAll(".drawer-body .tab-panel").forEach(p => p.classList.remove("active"));
        tabBtn.classList.add("active");
        tabBtn.setAttribute("aria-selected", "true");
        const panel = document.getElementById(targetId);
        if (panel) panel.classList.add("active");
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        howModal.classList.add("hidden");
        drawer.classList.add("hidden");
      }
    });
  }

  // Boot
  bindEvents();
  updateHomeAggregateDisplay();
  initOfflineStatus();
  loadPackRegistry();
})();
