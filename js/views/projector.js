/* Projector mode — one line, the whole screen, driven from the keyboard.
 *
 * The premise is that this screen IS the screen the sangat is looking at.
 * There is no second operator window, so everything the operator needs has to
 * live on the same display without spoiling it: hence a glass sidebar that
 * slides away to the right, and a stage that gives its whole width to one
 * line of Gurbani.
 *
 * Three decisions worth knowing about before changing anything here:
 *
 *   Type is fitted once per shabad, not per line. Fitting each line
 *   separately would fill the screen better but the text would jump a size on
 *   every advance, which looks broken from the back of a hall. So the size is
 *   the largest at which the longest line of THIS shabad still fits, and it
 *   then holds for the whole shabad.
 *
 *   Leaving full screen does not leave projector mode. Immersive reading ties
 *   the two together, but a presenter may well have the window on a second
 *   display and no interest in the browser's own full screen. Escape, and the
 *   exit button, are the ways out.
 *
 *   Advance is bound to arrows, space, page up/down and Enter, because a
 *   presentation clicker sends one of those and you do not get to choose
 *   which.
 */

import { el, clear, iconBtn } from "../ui.js";
import { Icons } from "../icons.js";
import { store, PROJ_PRESETS, WEIGHTS, FONTS, isDarkColour, fontVars } from "../store.js";
import { loadRecord, historyLine } from "../record.js";
import { setGur, fontSample } from "../script.js";
import { search as runSearch, loadIndex, indexReady, getMeta } from "../data.js";
import { baniName } from "../banis-info.js";
import { KB_ROWS, A2U, LETTER_NAMES, toGurmukhi, toAscii, realLetters, WILD } from "../gurmukhi.js";
import { offlinePanel } from "./offline-panel.js";

const MIN_LETTERS = 2;

/* Keys that always move the slides, even while a text field in the panel has
 * the cursor. A presentation clicker sends one of these, and an operator who
 * has just picked a shabad expects → to move to the next line, not to move a
 * text caret in a search box. Nothing is lost: the search field redraws its
 * letters and puts the caret at the end on every keystroke anyway, so there
 * is no mid-word editing for ← and → to do. Space stays with the field. */
const SLIDE_KEYS = new Set(["ArrowLeft", "ArrowRight", "PageUp", "PageDown"]);
const TABS = [
  { id: "lines",  label: "Lines",  icon: "list",    key: "1" },
  { id: "banis",  label: "Banis",  icon: "book",    key: "2" },
  { id: "search", label: "Search", icon: "search",  key: "3" },
  { id: "recent", label: "Recent", icon: "clock",   key: "4" },
  { id: "look",   label: "Look",   icon: "palette", key: "5" },
];

export function projectorView({ onExit } = {}) {
  /* tabindex -1: not in the Tab order, but able to hold focus. The slideshow
     needs somewhere to put the keyboard that is not a text field. */
  const root = el("div.proj", { hidden: true, "aria-hidden": "true", tabindex: "-1" });

  /* --- stage ------------------------------------------------------------- */
  const slideGur = el("div.pj-gur.gur");
  const slideTl = el("div.pj-tl");
  const slideEn = el("div.pj-en");
  const slidePa = el("div.pj-pa.gur");
  const slide = el("div.pj-slide", {}, [slideGur, slideTl, slideEn, slidePa]);
  const stageInner = el("div.pj-stage-inner", {}, [slide]);
  const caption = el("div.pj-caption");
  const stage = el("div.pj-stage", {}, [stageInner, caption]);

  /* What the screen shows when it is blanked. An empty screen mid-diwan reads
     as a fault; the Name does not. */
  const blankText = el("div.pj-blank-word.gur");
  const blankWord = el("div.pj-blank", { "aria-hidden": "true" }, [blankText]);
  const projFont = () => store.get("projFont");

  /* An off-screen twin of the slide, used to measure candidate type sizes
     without the real one flickering through them. */
  const mGur = el("div.pj-gur.gur");
  const mTl = el("div.pj-tl");
  const mEn = el("div.pj-en");
  const mPa = el("div.pj-pa.gur");
  const measure = el("div.pj-slide.pj-measure", { "aria-hidden": "true" },
                     [mGur, mTl, mEn, mPa]);
  stageInner.append(measure);

  /* --- sidebar ------------------------------------------------------------ */
  const tabStrip = el("div.pj-tabs", { role: "tablist" });
  const panes = {};
  const body = el("div.pj-body");
  const grip = el("div.pj-grip", { role: "separator", "aria-label": "Resize panel" });

  const noticeEl = el("div.pj-notice", { role: "status", hidden: true });
  const side = el("aside.pj-side", { "aria-label": "Projector controls" }, [
    grip,
    el("div.pj-side-head", {}, [tabStrip]),
    noticeEl,
    body,
  ]);
  let noticeTimer = null;
  function notice(text) {
    noticeEl.textContent = text;
    noticeEl.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { noticeEl.hidden = true; }, 6000);
  }

  /* One control for the panel, in one place.
   *
   * There used to be two: a » in the panel's header to hide it, and a tab on
   * the screen edge to bring it back - different buttons, different places,
   * and it read as two things fighting over one job. Now there is a single
   * pull-tab at mid-height that rides on the panel's left edge and travels
   * with it, so the way out is exactly where the way back in will be. */
  const sideToggle = iconBtn("caretsRight", "Hide the panel  ·  S",
                         () => setSide(root.classList.contains("side-closed")),
                         "pj-pull");

  /* --- the bar that is only there when the pointer moves ------------------
     Off unless asked for in Look → On screen. Everything on it is also a key
     (← → B Esc) and a click, and a row of buttons surfacing over the Gurbani
     each time the mouse is touched was more distraction than help. */
  const bar = el("div.pj-bar", {}, [
    iconBtn("arrowUp", "Previous line  ·  ←", () => step(-1), "pj-ib"),
    iconBtn("arrowDown", "Next line  ·  →", () => step(1), "pj-ib"),
    iconBtn("circleHalf", "Blank the screen  ·  B", () => toggleBlank(), "pj-ib"),
    iconBtn("xmark", "Leave projector  ·  Esc", () => exit(), "pj-ib"),
  ]);

  /* Click areas. Invisible by default - this screen is the hall's screen -
     and drawn only for the operator: a faint chevron where the pointer is,
     a pulse when a click lands, and a labelled outline on request. They let
     nothing through themselves (pointer-events: none); clicks are hit-tested
     against their rectangles, so the CSS that draws them is also the one
     definition of where they are. */
  const zone = (cls, icon, label) => el(`div.pj-zone.${cls}`, {}, [
    el("span.pj-zone-hint", { html: Icons[icon] }),
    el("span.pj-zone-label", { text: label }),
  ]);
  const zonePrev = zone("prev", "chevronLeft", "Previous");
  const zoneNext = zone("next", "chevronRight", "Next");
  const zones = el("div.pj-zones", { "aria-hidden": "true" }, [zonePrev, zoneNext]);

  root.append(stage, blankWord, zones, side, sideToggle, bar);

  /* --- state -------------------------------------------------------------- */
  let on = false;
  let record = null, what = null;
  let at = 0;                     // index of the line on screen
  let blank = false;
  let fitPx = 64;
  let resizeTimer = null;

  /* ====================================================================== */
  /*  entering and leaving                                                   */
  /* ====================================================================== */

  async function enter(target) {
    if (on) return;
    on = true;
    root.hidden = false;
    root.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("projecting");
    paintColours();
    applyBar();
    drawLines(); drawRecent(); drawBanis();   // in the reader's current face
    setSide(store.get("projSideOpen"), { silent: true });
    setTab(store.get("projTab") || "lines", { silent: true });
    /* Take the keyboard. Until this, focus stayed wherever it was in the app
       behind the projector - usually the "Search banis" field, which is
       focused when the page loads - and the arrow keys went into a text box
       nobody could see. Whether they then worked depended on the panel state
       and on the browser, which is why it looked random. */
    handBack();
    wake();

    /* Deliberately not awaited. Full screen is a nicety that the browser may
       refuse, defer to a user gesture, or - inside an embedded view - never
       settle at all. Awaiting it once left the stage blank forever while the
       promise hung. Getting the words up is the job; the window chrome can
       catch up on its own. */
    document.documentElement.requestFullscreen?.().catch(() => {});

    if (target) await open(target, { remember: false });
    else if (!record) drawIdle();
    else { layout(); showLine(at); }
  }

  function exit() {
    if (!on) return;
    on = false;
    root.hidden = true;
    root.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("projecting");
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    onExit?.(what);
  }

  /* ====================================================================== */
  /*  what is on the stage                                                   */
  /* ====================================================================== */

  /* `remember: false` is for putting back what was already on screen - the
     reader's shabad when the projector opens. It is already in Recent, and
     recording it again moved it above what was opened after it. */
  async function open(target, { remember = true } = {}) {
    const next = { type: target.type, id: target.id };
    let loaded;
    try {
      loaded = await loadRecord(next);
    } catch {
      // Keep what is on the screen. The hall sees the stage, so the failure
      // is told to the operator in the panel, not projected over the Gurbani.
      notice(navigator.onLine
        ? "Could not open that — the connection may have dropped."
        : "Not available offline. Download everything from Look → Offline next time you are connected.");
      if (!record) drawIdle();
      return;
    }
    what = next;
    record = loaded;

    if (remember) store.pushHistory({
      type: what.type, id: what.id, title: record.title,
      subtitle: record.subtitle || null,
      ...historyLine(record, target.focusLine),
    });

    const i = target.focusLine != null
      ? Math.max(0, record.lines.findIndex((l) => l.key === target.focusLine))
      : 0;
    at = i;
    layout();
    showLine(at);
    drawLines();
    drawRecent();
  }

  function drawIdle() {
    slideGur.textContent = "";
    slideTl.textContent = "";
    slideEn.textContent = "Search for a line, or pick one from Recent.";
    slidePa.textContent = "";
    caption.textContent = "";
  }

  function showLine(i) {
    if (!record || !record.lines.length) return;
    at = Math.max(0, Math.min(i, record.lines.length - 1));
    const p = store.all;
    const line = record.lines[at];

    setGur(slideGur, line.gurmukhi, line.ascii, { font: projFont(), larivaar: p.projLarivaar });
    setLine(slideTl, p.projTranslit && line.translit);
    setLine(slideEn, p.projEn && line.en);
    setLine(slidePa, p.projPa && line.pa);

    caption.hidden = !p.projCaption;
    caption.textContent = [
      record.title,
      `${at + 1} of ${record.lines.length}`,
    ].filter(Boolean).join("   ·   ");

    markCurrentLine();
    if (blank) toggleBlank();      // advancing un-blanks; that is what B is for
  }

  const setLine = (node, text) => {
    node.textContent = text || "";
    node.hidden = !text;
  };

  /**
   * Give the keyboard back to the slideshow.
   *
   * Picking something from the panel is the moment the operator's attention
   * moves back to the screen - so that is the moment →, Space and the
   * clicker must work again. Without this, focus stayed in the search field
   * after a pick, and every arrow moved a text caret nobody could see.
   */
  /* Bring a row into view inside its own list, and move nothing else.
   * scrollIntoView() scrolls every scrollable ancestor to reveal the row -
   * including the projector itself when the row sits in the closed, off-screen
   * panel. That is how the stage came to slide sideways on each arrow press. */
  function revealIn(list, row) {
    if (!row) return;
    const l = list.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < l.top) list.scrollTop -= l.top - r.top;
    else if (r.bottom > l.bottom) list.scrollTop += r.bottom - l.bottom;
  }

  /* Belt and braces with overflow: clip. If anything ever does scroll the
   * projector, put it back. */
  const unscroll = () => { if (root.scrollLeft || root.scrollTop) root.scrollTo(0, 0); };

  function handBack() {
    const a = document.activeElement;
    if (a && a !== root && root.contains(a)) a.blur?.();
    if (on) root.focus({ preventScroll: true });
  }

  function step(d) {
    if (!record) return;
    const next = at + d;
    if (next < 0 || next >= record.lines.length) return;
    showLine(next);
  }

  function toggleBlank() {
    blank = !blank;
    root.classList.toggle("blank", blank);
  }

  /* ====================================================================== */
  /*  fitting the type                                                       */
  /* ====================================================================== */

  /**
   * The largest size at which every line of this shabad still fits the stage.
   *
   * Measuring all of them would be wasteful, so the three heaviest lines are
   * measured and the smallest of the three answers wins. Weight is the length
   * of everything that will actually be drawn, which is what drives height.
   */
  function layout() {
    if (!record || !record.lines.length) return;
    const p = store.all;

    /* Measure against the CONTENT box, not the padding box. An absolutely
       positioned child resolves left/right against the padding box, so a
       measuring twin left to size itself came out wider than the real slide
       will ever be - and every line it approved then overflowed. */
    const cs = getComputedStyle(stageInner);
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const availW = stageInner.clientWidth - padX;
    const avail = (stageInner.clientHeight - padY) * 0.98 * (p.projScale || 1);
    if (avail <= 0 || availW <= 0) return;
    measure.style.width = `${availW}px`;

    const weigh = (l) =>
      (l.gurmukhi || "").length * 2.2 +
      (p.projTranslit ? (l.translit || "").length : 0) * 0.8 +
      (p.projEn ? (l.en || "").length : 0) * 0.8 +
      (p.projPa ? (l.pa || "").length : 0) * 1.0;

    const worst = [...record.lines].sort((a, b) => weigh(b) - weigh(a)).slice(0, 3);

    let best = 220;
    for (const line of worst) {
      setGur(mGur, line.gurmukhi, line.ascii, { font: projFont(), larivaar: p.projLarivaar });
      setLine(mTl, p.projTranslit && line.translit);
      setLine(mEn, p.projEn && line.en);
      setLine(mPa, p.projPa && line.pa);

      let lo = 14, hi = 220;
      for (let i = 0; i < 11; i++) {
        const mid = (lo + hi) / 2;
        measure.style.setProperty("--pg", `${mid}px`);
        if (measure.scrollHeight <= avail) lo = mid; else hi = mid;
      }
      best = Math.min(best, lo);
    }

    fitPx = Math.max(14, best);
    slide.style.setProperty("--pg", `${fitPx}px`);
  }

  /* ====================================================================== */
  /*  the sidebar                                                            */
  /* ====================================================================== */

  function setSide(open, { silent } = {}) {
    // Out of the panel BEFORE it becomes inert. Browsers disagree about what
    // happens to focus inside a subtree that turns inert - Chrome moves it to
    // the body, Safari can leave it where it was - and "where it was" is a
    // hidden search field that then eats every arrow key. Do not leave it to
    // the browser.
    if (!open) handBack();
    root.classList.toggle("side-closed", !open);
    unscroll();
    sideToggle.innerHTML = open ? Icons.caretsRight : Icons.caretsLeft;
    sideToggle.setAttribute("aria-label", open ? "Hide the panel  ·  S" : "Show the panel  ·  S");
    sideToggle.title = sideToggle.getAttribute("aria-label");
    /* Moved off screen by a transform, the panel is still in the layout and
       still focusable. `inert` is what actually takes it out of reach, so
       nothing inside it can pull itself back into view. */
    side.inert = !open;
    if (open && !root.contains(document.activeElement)) handBack();
    if (!silent) { store.set("projSideOpen", !!open); wake(); }
    // The stage narrows or widens, so the fitted size is no longer right. The
    // ResizeObserver below refits once the stage has actually settled.
  }

  function setTab(id, { silent } = {}) {
    store.set("projTab", id);
    /* Asking for a tab means asking to see it. Without this, `3` for Search
       left the panel closed and then focused a field inside it, and the
       browser scrolled the panel into view to reveal the focus - so it looked
       open while the state, the button and the handle all still said closed. */
    if (!silent && root.classList.contains("side-closed")) setSide(true);
    [...tabStrip.children].forEach((b) =>
      b.setAttribute("aria-selected", String(b.dataset.tab === id)));
    Object.entries(panes).forEach(([k, node]) => { node.hidden = k !== id; });
    /* Everything already typed is selected, so the next search is just typed
       over the last one - no clearing first. */
    if (id === "search" && !silent) setTimeout(focusQuery, 30);
    if (id === "recent") drawRecent();
    if (id === "banis") drawBanis();
    if (id === "lines") markCurrentLine();
  }

  TABS.forEach((t) => tabStrip.append(el("button.pj-tab", {
    role: "tab", dataset: { tab: t.id }, "aria-selected": "false",
    title: `${t.label}  ·  ${t.key}`,
    onclick: () => setTab(t.id),
  }, [
    el("span.pj-tab-icon", { html: Icons[t.icon] || "" }),
    el("span", { text: t.label }),
  ])));

  /* --- Lines -------------------------------------------------------------- */
  const linesList = el("div.pj-list");
  panes.lines = el("div.pj-pane", {}, [linesList]);

  function drawLines() {
    clear(linesList);
    if (!record) {
      linesList.append(el("div.pj-empty", { text: "Nothing open yet." }));
      return;
    }
    record.lines.forEach((line, i) => {
      linesList.append(el("button.pj-line", {
        dataset: { i: String(i) },
        "aria-current": "false",
        onclick: () => { showLine(i); handBack(); },
      }, [
        el("span.pj-line-n", { text: String(i + 1) }),
        setGur(el("span.pj-line-gur.gur"), line.gurmukhi, line.ascii),
      ]));
    });
    markCurrentLine();
  }

  function markCurrentLine() {
    const rows = linesList.children;
    for (const r of rows) r.setAttribute("aria-current", String(+r.dataset.i === at));
    revealIn(linesList, rows[at]);
  }

  /* --- Banis ---------------------------------------------------------------
   * The catalogue, so a bani can be put on the screen without leaving
   * projector mode. Opening one goes through the same open() as everything
   * else, so it lands in Recent too.
   */
  const baniFilter = el("input", {
    type: "search", spellcheck: "false", autocomplete: "off",
    placeholder: "Filter banis", "aria-label": "Filter banis",
    oninput: () => drawBanis(),
    onkeydown: (e) => {
      if (SLIDE_KEYS.has(e.key)) return;     // to the slideshow
      if (e.key === "Escape") {
        e.preventDefault(); e.stopPropagation();
        if (baniFilter.value) { baniFilter.value = ""; drawBanis(); } else handBack();
      } else e.stopPropagation();
    },
  });
  const baniList = el("div.pj-list");
  panes.banis = el("div.pj-pane", {}, [
    el("div.pj-field", {}, [
      el("span.pj-field-icon", { html: Icons.search }), baniFilter,
    ]),
    baniList,
  ]);

  let allBanis = null;
  async function drawBanis() {
    if (!allBanis) {
      baniList.replaceChildren(el("div.pj-empty", { text: "Loading…" }));
      allBanis = (await getMeta()).banis || [];
    }
    const q = baniFilter.value.trim().toLowerCase();
    const shown = allBanis.filter((b) =>
      !q || baniName(b).toLowerCase().includes(q) ||
      (b.unicode || "").includes(baniFilter.value.trim()));

    clear(baniList);
    if (!shown.length) {
      baniList.append(el("div.pj-empty", { text: "No bani by that name." }));
      return;
    }
    shown.forEach((b) => {
      baniList.append(el("button.pj-recent", {
        onclick: () => { open({ type: "bani", id: b.bani_id }); handBack(); },
      }, [
        setGur(el("div.pj-recent-gur.gur"), b.unicode || "", b.gurmukhi_ascii),
        el("div.pj-recent-meta", { text: baniName(b) }),
      ]));
    });
  }

  /* --- Search ------------------------------------------------------------- */
  const qInput = el("input", {
    type: "search", spellcheck: "false", autocomplete: "off",
    placeholder: "First letter of each word",
    "aria-label": "Search Gurbani",
    class: "pj-gur-input",
    oninput: () => { normaliseField(); runQuery(); },
    onkeydown: onQueryKey,
  });
  const qMeta = el("div.pj-meta");
  const qResults = el("div.pj-list");
  const qKeys = el("div.pj-keys");
  const kbToggle = iconBtn("keyboard", "Show or hide the keyboard",
                           () => { store.toggle("projKeyboard"); drawKeys(); }, "pj-ib");
  const qClear = iconBtn("xmark", "Clear the search", () => {
    qInput.value = ""; runQuery(); qInput.focus({ preventScroll: true });
  }, "pj-ib pj-clear");
  qClear.hidden = true;

  function focusQuery() {
    qInput.focus({ preventScroll: true });
    qInput.select();
  }

  panes.search = el("div.pj-pane.pj-pane-search", {}, [
    el("div.pj-field", {}, [
      el("span.pj-field-icon", { html: Icons.search }),
      qInput,
      qClear,
      kbToggle,
    ]),
    qMeta, qResults, qKeys,
  ]);

  /* The field shows Gurmukhi, whatever was typed.
   *
   * On a physical keyboard the operator types Latin - j k r - because that is
   * the encoding the index is built on. But the sangat can see this panel, and
   * "jkr" means nothing to them. So every keystroke is folded to the index
   * form and the field is redrawn in Gurmukhi: type j, see ਜ. One letter is
   * one codepoint (the nukta letters are precomposed), so Backspace removes
   * exactly one letter. */
  function normaliseField() {
    const shown = toGurmukhi(toAscii(qInput.value));
    if (qInput.value !== shown) {
      qInput.value = shown;
      qInput.setSelectionRange?.(shown.length, shown.length);
    }
  }

  let qToken = 0;
  async function runQuery() {
    const mine = ++qToken;
    const letters = toAscii(qInput.value);
    qClear.hidden = !qInput.value;

    if (letters.length < MIN_LETTERS || !realLetters(letters)) {
      qMeta.textContent = "";
      clear(qResults);
      qResults.append(el("div.pj-empty", {
        text: "Two letters is enough to start. Not sure of one? " +
              "Type _ or - in its place and any letter matches there.",
      }));
      return;
    }

    if (!indexReady()) {
      qMeta.textContent = "Preparing search…";
      clear(qResults);
      const fill = el("div.pj-progress-fill");
      qResults.append(el("div.pj-progress", {}, [fill]));
      try {
        await loadIndex((f) => { fill.style.width = `${Math.round(f * 100)}%`; });
      } catch {
        if (mine !== qToken) return;
        qMeta.textContent = "";
        clear(qResults);
        qResults.append(el("div.pj-empty", {
          text: "Search needs its index, which is not on this device yet. " +
                "Download everything from Look → Offline next time you are connected.",
        }));
        return;
      }
      if (mine !== qToken) return;
    }

    const res = await runSearch(letters, { mode: "anywhere", limit: 80 });
    if (mine !== qToken) return;

    qMeta.textContent = res.total
      ? `${res.capped ? "2000+" : res.total} result${res.total === 1 ? "" : "s"}`
      : "No matches";

    clear(qResults);
    if (!res.rows.length) {
      qResults.append(el("div.pj-empty", { text: "Try fewer letters, or check their order." }));
      return;
    }
    res.rows.forEach((r, i) => {
      qResults.append(el("button.pj-result", {
        dataset: { i: String(i) },
        "aria-selected": String(i === 0),
        onclick: () => {
          open({ type: "shabad", id: r.shabad_id, focusLine: r.verse_id });
          handBack();
        },
      }, [
        setGur(el("div.pj-result-gur.gur"), r.gurmukhi, r.gurmukhi_ascii),
        el("div.pj-result-meta", { text: r.page_no ? `Ang ${r.page_no}` : "" }),
      ]));
    });
  }

  function onQueryKey(e) {
    if (SLIDE_KEYS.has(e.key)) return;       // to the slideshow - see SLIDE_KEYS
    const rows = [...qResults.querySelectorAll(".pj-result")];
    const cur = rows.findIndex((n) => n.getAttribute("aria-selected") === "true");
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); e.stopPropagation();
      if (!rows.length) return;
      const next = Math.max(0, Math.min(rows.length - 1,
        (cur < 0 ? 0 : cur) + (e.key === "ArrowDown" ? 1 : -1)));
      rows.forEach((n, i) => n.setAttribute("aria-selected", String(i === next)));
      revealIn(qResults, rows[next]);
    } else if (e.key === "Enter") {
      e.preventDefault(); e.stopPropagation();
      (rows[cur < 0 ? 0 : cur])?.click();
    } else if (e.key === "Escape") {
      e.preventDefault(); e.stopPropagation();
      // A second Esc leaves the field entirely and gives the keyboard back to
      // the slides, so S, B and the number keys work again at once.
      if (qInput.value) { qInput.value = ""; runQuery(); } else handBack();
    } else {
      // Everything else typed in the field belongs to the field, not to the
      // slideshow: space must be able to be a space.
      e.stopPropagation();
    }
  }

  function drawKeys() {
    clear(qKeys);
    const showing = store.get("projKeyboard");
    kbToggle.classList.toggle("on", showing);
    qKeys.hidden = !showing;
    if (!showing) return;
    const grid = el("div.pj-keys-grid");
    KB_ROWS.flat().forEach((ch) => {
      grid.append(el("button.pj-key", {
        title: `${LETTER_NAMES[ch] || ch} — the “${ch}” key`,
        onclick: () => { qInput.value += A2U[ch] || ch; normaliseField(); runQuery(); qInput.focus({ preventScroll: true }); },
      }, [
        el("span.pj-key-g.gur", { text: A2U[ch] || ch }),
        el("span.pj-key-a", { text: ch }),
      ]));
    });
    const back = el("button.pj-key.pj-key-wide", {
      title: "Delete the last letter",
      onclick: () => {
        qInput.value = qInput.value.slice(0, -1); runQuery(); qInput.focus({ preventScroll: true });
      },
    }, [el("span.pj-key-a", { text: "⌫" })]);
    const clr = el("button.pj-key.pj-key-wide", {
      title: "Clear",
      onclick: () => { qInput.value = ""; runQuery(); qInput.focus({ preventScroll: true }); },
    }, [el("span.pj-key-a", { text: "clear" })]);
    const any = el("button.pj-key.pj-key-wide", {
      title: "Any one letter - for a letter you are not sure of",
      onclick: () => { qInput.value += WILD; normaliseField(); runQuery(); qInput.focus({ preventScroll: true }); },
    }, [el("span.pj-key-a", { text: "_ any" })]);
    qKeys.append(grid, el("div.pj-keys-row", {}, [any, back, clr]));
  }

  /* --- Recent ------------------------------------------------------------- */
  const recentList = el("div.pj-list");
  panes.recent = el("div.pj-pane", {}, [
    el("div.pj-note", { text: "Everything opened in the last 24 hours." }),
    recentList,
  ]);

  function drawRecent() {
    clear(recentList);
    const items = store.recentHistory();
    if (!items.length) {
      recentList.append(el("div.pj-empty", {
        text: "Nothing yet. What you open appears here.",
      }));
      return;
    }
    items.forEach((h) => {
      recentList.append(el("button.pj-recent", {
        onclick: () => {
          open({ type: h.type, id: h.id, focusLine: h.focusLine ?? null });
          handBack();
        },
      }, [
        setGur(el("div.pj-recent-gur.gur"), h.gurmukhi || h.title || "", h.gurmukhiAscii),
        el("div.pj-recent-meta", {
          text: [h.title, ago(h.at)].filter(Boolean).join("   ·   "),
        }),
      ]));
    });
  }

  function ago(t) {
    const m = Math.round((Date.now() - (t || 0)) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h === 1 ? "an hour ago" : `${h} hours ago`;
  }

  /* --- Look ---------------------------------------------------------------- */
  panes.look = el("div.pj-pane.pj-pane-look");
  buildLook();

  function buildLook() {
    const pane = panes.look;
    clear(pane);

    pane.append(el("div.pj-group-title", { text: "Colour" }));
    const sw = el("div.pj-swatches");
    PROJ_PRESETS.forEach((pr) => {
      sw.append(el("button.pj-swatch", {
        title: pr.label, "aria-label": pr.label,
        "aria-pressed": String(store.get("projPreset") === pr.id),
        style: { background: pr.bg, color: pr.ink },
        text: "ੴ",
        onclick: () => {
          store.update({ projPreset: pr.id, projBg: pr.bg, projInk: pr.ink });
          paintColours(); buildLook();
        },
      }));
    });
    pane.append(sw);

    pane.append(el("div.pj-colours", {}, [
      colourField("Background", "projBg"),
      colourField("Text", "projInk"),
    ]));

    /* The face. Each tile is set in the face it names, so the choice is made
       by looking, not by reading names. Sant Lipi stays the default. */
    pane.append(el("div.pj-group-title", { text: "Gurmukhi font" }));
    const fonts = el("div.pj-fonts");
    FONTS.forEach((ft) => {
      fonts.append(el("button.pj-font", {
        "aria-pressed": String((store.get("projFont") || "Sant Lipi") === ft.value),
        title: `${ft.label} · ${ft.note}`,
        onclick: () => {
          store.set("projFont", ft.value);
          paintColours(); buildLook();
          refitWhenLoaded(ft.value);
        },
      }, [
        el("span.pj-font-sample", { text: fontSample(ft.value),
                                     style: { fontFamily: `"${ft.value}"` } }),
        el("span.pj-font-name", { text: ft.label }),
      ]));
    });
    pane.append(fonts);
    pane.append(seg("Weight", WEIGHTS.map((w) => ({ value: w.value, label: w.label })),
      store.get("projWeight"),
      (v) => { store.set("projWeight", v); paintColours(); layout(); showLine(at); }));

    /* Sizes, one per kind of text.
       Gurbani is a share of the screen - 100% is as large as this shabad
       allows. The rest are relative to it, so each can be taken up or down on
       its own; making one larger shrinks the Gurbani just enough that
       everything still fits, because nothing on a projector may fall off the
       bottom. */
    pane.append(el("div.pj-group-title", { text: "Size" }));
    pane.append(range({
      label: "Gurbani", min: 40, max: 100, step: 1,
      value: Math.round((store.get("projScale") || 1) * 100),
      format: (v) => (v === 100 ? "Fill" : `${v}%`),
      onInput: (v) => { store.set("projScale", v / 100); layout(); },
    }));
    [
      ["Transliteration", "projTlScale"],
      ["English", "projEnScale"],
      ["Punjabi", "projPaScale"],
    ].forEach(([label, key]) => pane.append(range({
      label, min: 50, max: 200, step: 5,
      value: Math.round((store.get(key) || 1) * 100),
      format: (v) => `${v}%`,
      onInput: (v) => { store.set(key, v / 100); paintColours(); layout(); },
    })));
    pane.append(el("button.pj-reset", {
      text: "Reset sizes",
      onclick: () => {
        store.update({ projScale: 1, projTlScale: 1, projEnScale: 1, projPaScale: 1 });
        paintColours(); layout(); buildLook();
      },
    }));

    pane.append(el("div.pj-group-title", { text: "Layout" }));
    pane.append(seg("Alignment", [
      { value: "center", label: "Centred" },
      { value: "start", label: "Natural" },
    ], store.get("projAlign"), (v) => { store.set("projAlign", v); paintColours(); }));

    pane.append(el("div.pj-group-title", { text: "Show with each line" }));
    pane.append(
      toggle("Transliteration", "projTranslit"),
      toggle("English translation", "projEn"),
      toggle("Punjabi translation", "projPa"),
      toggle("Larivaar", "projLarivaar"),
      toggle("Caption at the foot", "projCaption"),
    );

    pane.append(el("div.pj-group-title", { text: "On screen" }));
    pane.append(
      toggle("Buttons at the top", "projBar", (v) => { applyBar(); if (v) wake(); }),
      el("div.pj-note", { text:
        "Previous, next, blank and leave, shown for a moment when the mouse moves. " +
        "Off, the keys do the same: ← → B and Esc." }),
    );

    /* Mouse. Clicking the stage moves between lines, for an operator with a
       mouse in hand rather than a keyboard. */
    pane.append(el("div.pj-group-title", { text: "Mouse" }));
    const how = el("div.pj-note.pj-mouse-note");
    const describe = () => {
      how.textContent = !store.get("projClickNav")
        ? "Off. Clicking the screen does nothing; keys and the panel still work."
        : store.get("projClickLayout") === "sides"
          ? "Click the left third to go back, anywhere else to go forward. " +
            "Pressing the scroll wheel also goes forward."
          : "Click the bottom-left to go back, the bottom-right to go forward. " +
            "The middle and the top do nothing, so a stray click cannot skip a line. " +
            "Pressing the scroll wheel, anywhere, also goes forward.";
    };
    describe();
    pane.append(
      toggle("Click to change lines", "projClickNav", (v) => {
        applyMouse(); describe(); if (v) showZones(3000);
      }),
      seg("Click areas", [
        { value: "corners", label: "Bottom corners" },
        { value: "sides", label: "Left · Right" },
      ], store.get("projClickLayout"), (v) => {
        store.set("projClickLayout", v); applyMouse(); describe(); showZones(3000);
      }),
      toggle("Hint where the pointer is", "projClickHint", () => applyMouse()),
      how,
      el("button.pj-ghost", { text: "Show click areas", onclick: () => showZones(4000) }),
    );

    // The hall is where offline matters most, so the control lives here too,
    // not only in Settings behind the projector.
    pane.append(el("div.pj-group-title", { text: "Offline" }), offlinePanel());

    pane.append(el("div.pj-group-title", { text: "Keys" }));
    [
      ["→  ␣  ⇟", "Next line — even while typing in search"],
      ["←  ⇞", "Previous line"],
      ["B", "Blank the screen — ਵਾਹਿਗੁਰੂ"],
      ["S", "Show or hide this panel"],
      ["1 – 5", "Lines · Banis · Search · Recent · Look"],
      ["/", "Jump to search"],
      ["+  −", "Text size"],
      ["Click", "The click areas — see Mouse, above"],
      ["Wheel press", "Next line"],
      ["Esc", "Leave projector"],
      ["Esc", "In a search field: clear it, then back to the slides"],
    ].forEach(([k, w]) => pane.append(el("div.pj-keyrow", {}, [
      el("span", { text: w }),
      el("span.pj-kbd", { text: k }),
    ])));
  }

  function colourField(label, key) {
    const input = el("input.pj-colour", {
      type: "color", value: store.get(key), "aria-label": label,
      oninput: (e) => {
        store.update({ [key]: e.target.value, projPreset: "custom" });
        paintColours();
      },
    });
    return el("label.pj-colour-row", {}, [el("span", { text: label }), input]);
  }

  function toggle(label, key, onChange) {
    const b = el("button.pj-toggle", {
      role: "switch", "aria-checked": String(!!store.get(key)),
      onclick: () => {
        const next = !store.get(key);
        store.set(key, next);
        b.setAttribute("aria-checked", String(next));
        if (onChange) onChange(next);
        else { layout(); showLine(at); }      // the streams change what fits
      },
    }, [el("span", { text: label }), el("span.pj-switch")]);
    return b;
  }

  function range({ label, min, max, step, value, format, onInput }) {
    const out = el("span.pj-range-v", { text: format ? format(value) : String(value) });
    return el("div.pj-range", {}, [
      el("div.pj-range-lab", {}, [el("span", { text: label }), out]),
      el("input.pj-slider", {
        type: "range", min, max, step, value, "aria-label": label,
        oninput: (e) => {
          const v = Number(e.target.value);
          out.textContent = format ? format(v) : String(v);
          onInput(v);
        },
      }),
    ]);
  }

  function seg(label, options, value, onchange) {
    const wrap = el("div.pj-seg", { role: "group", "aria-label": label });
    options.forEach((o) => {
      const b = el("button", {
        text: o.label, "aria-pressed": String(o.value === value),
        onclick: () => {
          [...wrap.children].forEach((c) => c.setAttribute("aria-pressed", "false"));
          b.setAttribute("aria-pressed", "true");
          onchange(o.value);
        },
      });
      wrap.append(b);
    });
    return el("div.pj-range", {}, [
      el("div.pj-range-lab", {}, [el("span", { text: label })]), wrap,
    ]);
  }

  /* ====================================================================== */
  /*  colours                                                                */
  /* ====================================================================== */

  function paintColours() {
    applyMouse();
    const bg = store.get("projBg") || "#000";
    const ink = store.get("projInk") || "#fff";
    root.style.setProperty("--proj-bg", bg);
    root.style.setProperty("--proj-ink", ink);
    root.style.setProperty("--proj-align",
      store.get("projAlign") === "start" ? "start" : "center");
    /* On the stage only, not on .proj as a whole. A heavier face carries
       further through a lamp than a larger light one - but the control means
       "the Gurbani being projected", so the panel's own lists stay regular
       and the reader behind is untouched either way. */
    const w = String(store.get("projWeight") || 400);
    const f = fontVars(projFont());
    for (const node of [stage, blankWord]) {
      node.style.setProperty("--gur-weight", w);
      node.style.setProperty("--gur-font", f.unicode);         // translations
      node.style.setProperty("--gur-ascii-font", f.ascii);     // the line itself
    }
    // ਵਾਹਿਗੁਰੂ, in whichever encoding the projector's face needs
    setGur(blankText, "ਵਾਹਿਗੁਰੂ", "vwihgurU", { font: projFont() });
    root.style.setProperty("--pj-tl", String(store.get("projTlScale") || 1));
    root.style.setProperty("--pj-en", String(store.get("projEnScale") || 1));
    root.style.setProperty("--pj-pa", String(store.get("projPaScale") || 1));
    // Glass, hairlines and hover states have to flip with the background, or
    // the panel is invisible on Paper and blinding on Black.
    root.dataset.lum = isDarkColour(bg) ? "dark" : "light";
  }

  /* ====================================================================== */
  /*  keyboard                                                               */
  /* ====================================================================== */

  function handleKey(e) {
    if (!on) return false;
    /* "Typing" means a text field the operator can actually see. A slider or
       colour well with focus is not typing - the arrows belong to the slides
       - and nothing inside a closed panel is typing, whatever the browser
       thinks has focus. */
    const t = e.target;
    const textual = t.tagName === "TEXTAREA" ||
      (t.tagName === "INPUT" && /^(search|text|)$/.test(t.type || ""));
    // A field in the app *behind* the projector is never typing: it cannot be
    // seen, so a key aimed at it is a key meant for the slides.
    const typing = textual && side.contains(t) &&
                   !root.classList.contains("side-closed");
    const mod = e.metaKey || e.ctrlKey;

    if (mod && e.key.toLowerCase() === "k") {
      e.preventDefault(); setTab("search"); qInput.focus({ preventScroll: true }); qInput.select(); return true;
    }
    if (e.key === "Escape") { e.preventDefault(); exit(); return true; }
    if (typing && !SLIDE_KEYS.has(e.key)) return true;

    switch (e.key) {
      case "ArrowRight": case "ArrowDown": case "PageDown": case " ":
      case "Enter":
        e.preventDefault(); step(1); return true;
      case "ArrowLeft": case "ArrowUp": case "PageUp": case "Backspace":
        e.preventDefault(); step(-1); return true;
      case "Home": e.preventDefault(); showLine(0); return true;
      case "End":
        e.preventDefault(); showLine((record?.lines.length || 1) - 1); return true;
      case "+": case "=":
        e.preventDefault(); nudgeScale(+0.05); return true;
      case "-": case "_":
        e.preventDefault(); nudgeScale(-0.05); return true;
      default: break;
    }

    const k = e.key.toLowerCase();
    if (k === "b") { e.preventDefault(); toggleBlank(); return true; }
    if (k === "s") { e.preventDefault(); setSide(root.classList.contains("side-closed")); return true; }
    if (k === "l") { e.preventDefault(); store.toggle("projLarivaar"); layout(); showLine(at); buildLook(); return true; }
    if (k === "/") { e.preventDefault(); setTab("search"); focusQuery(); return true; }
    if (k === "f") {
      e.preventDefault();
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      else document.documentElement.requestFullscreen?.().catch(() => {});
      return true;
    }
    const tab = TABS.find((t) => t.key === e.key);
    if (tab) { e.preventDefault(); setTab(tab.id); return true; }
    return true;   // projector mode swallows the rest rather than leaking keys
  }

  /* A face downloads the first time it is used, and measuring before it
     arrives fits the fallback font instead - then the real one lands larger
     and overflows. So fit now, and again once the browser has it. */
  function refitWhenLoaded(family) {
    layout(); showLine(at);
    document.fonts?.load?.(`400 48px "${family}"`, "ਸਤਿ")
      .then(() => { layout(); showLine(at); })
      .catch(() => {});
  }

  function nudgeScale(d) {
    // Rounded, or repeated nudges drift into 0.9500000000000001.
    const v = Math.round(
      Math.max(0.4, Math.min(1, (store.get("projScale") || 1) + d)) * 100) / 100;
    store.set("projScale", v);
    layout();
    buildLook();
  }

  /* ====================================================================== */
  /*  chrome that fades                                                      */
  /* ====================================================================== */

  let wakeTimer = null;
  function wake() {
    if (!on) return;
    root.classList.add("live");
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(() => root.classList.remove("live"), 2400);
  }
  root.addEventListener("mousemove", wake);

  /* --- mouse navigation --------------------------------------------------- */
  function zoneAt(x, y) {
    if (!on || !store.get("projClickNav")) return null;
    for (const [name, node] of [["prev", zonePrev], ["next", zoneNext]]) {
      const r = node.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return name;
    }
    return null;
  }

  function applyBar() { root.classList.toggle("bar-on", !!store.get("projBar")); }

  function applyMouse() {
    root.dataset.clicks = store.get("projClickNav") ? store.get("projClickLayout") : "off";
    root.classList.toggle("click-hint", !!store.get("projClickHint"));
  }

  let showTimer = null;
  function showZones(ms = 4000) {
    if (!store.get("projClickNav")) return;
    root.classList.add("show-zones");
    clearTimeout(showTimer);
    showTimer = setTimeout(() => root.classList.remove("show-zones"), ms);
  }

  function pulse(node) {
    node.classList.remove("pulse");
    void node.offsetWidth;                 // restart the animation on a quick second click
    node.classList.add("pulse");
  }

  root.addEventListener("click", (e) => {
    if (e.button !== 0) return;
    // The panel, the control bar and the pull-tab have their own jobs.
    if (side.contains(e.target) || bar.contains(e.target) || sideToggle.contains(e.target)) return;
    const z = zoneAt(e.clientX, e.clientY);
    if (!z) return;                        // the middle does nothing, on purpose
    step(z === "next" ? 1 : -1);
    if (store.get("projClickHint")) pulse(z === "next" ? zoneNext : zonePrev);
  });

  /* Pressing the scroll wheel - a middle click - goes to the next line, from
     anywhere on the stage: there is nothing to aim at when your finger is on
     the wheel. Rolling the wheel does NOT change lines; a nudge while reaching
     for the mouse must not skip one. Same switch as the click areas.

     mousedown is cancelled too, or Windows and Linux start "autoscroll" (the
     four-way arrow) on a middle press. */
  const onStage = (e) => !side.contains(e.target) && !bar.contains(e.target) &&
                          !sideToggle.contains(e.target);
  root.addEventListener("mousedown", (e) => {
    if (e.button === 1 && on && store.get("projClickNav") && onStage(e)) e.preventDefault();
  });
  root.addEventListener("auxclick", (e) => {
    if (e.button !== 1 || !on || !store.get("projClickNav") || !onStage(e)) return;
    e.preventDefault();
    step(1);
    if (store.get("projClickHint")) pulse(zoneNext);
  });

  // Which area the pointer is over, so the hint can appear there and nowhere
  // else. Cleared when it leaves, so nothing lingers on the projected screen.
  root.addEventListener("mousemove", (e) => {
    const z = side.contains(e.target) ? null : zoneAt(e.clientX, e.clientY);
    if ((root.dataset.hover || "") !== (z || "")) root.dataset.hover = z || "";
  });
  root.addEventListener("mouseleave", () => { root.dataset.hover = ""; });

  // Clicking the projected line is the universal "give me the keyboard back".
  stage.addEventListener("mousedown", () => handBack());
  blankWord.addEventListener("mousedown", () => handBack());

  /* --- resizing the panel -------------------------------------------------- */
  grip.addEventListener("mousedown", (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = store.get("projSideWidth") || 400;
    const move = (ev) => {
      const w = Math.round(Math.min(680, Math.max(320, startW - (ev.clientX - startX))));
      root.style.setProperty("--proj-side-w", `${w}px`);
      grip.dataset.w = String(w);
    };
    const up = () => {
      if (grip.dataset.w) store.set("projSideWidth", Number(grip.dataset.w));
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.body.style.cursor = "";
      layout();
    };
    document.body.style.cursor = "col-resize";
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  });

  /* Refit whenever the stage really changes size - the panel sliding in or
   * out, the window resizing, full screen coming or going.
   *
   * This replaced a fixed 260 ms timer after each open or close, which
   * assumed the slide animation would be over by then. It is not guaranteed
   * to be: a busy or backgrounded window runs timers while transitions stall,
   * and the type was then fitted to the wide stage and overflowed the narrow
   * one - the translation ran off the bottom under the caption. Measuring
   * when the size has stopped changing has no such assumption to break. */
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      if (!on) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => layout(), 90);
    }).observe(stageInner);
  } else {
    window.addEventListener("resize", () => {
      if (!on) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => layout(), 120);
    });
  }

  /* --- first paint of the panel -------------------------------------------- */
  body.append(panes.lines, panes.banis, panes.search, panes.recent, panes.look);
  root.style.setProperty("--proj-side-w", `${store.get("projSideWidth") || 400}px`);
  paintColours();
  drawKeys();
  runQuery();
  drawLines();
  drawRecent();
  drawBanis();

  return {
    root,
    enter, exit, open,
    isOn: () => on,
    handleKey,
    showing: () => what,
  };
}
