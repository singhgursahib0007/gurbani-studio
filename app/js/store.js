/* Preferences, saved items and window state.
 *
 * Everything the reader chooses is mirrored to localStorage on change, so the
 * app opens exactly as they left it - including the shape of the window: pane
 * widths, whether the sidebar is showing, the reading measure. On a desktop
 * those are as much a preference as the theme.
 *
 * Reads are wrapped in try/catch because private windows and blocked site
 * data make localStorage throw rather than return null.
 */

const KEY = "gurbani.studio.v1";
const PREFS_VERSION = 2;   // 2: Gurbani Akhar Heavy became the default face

export const DEFAULTS = Object.freeze({
  prefsVersion: PREFS_VERSION,

  /* appearance */
  theme: "auto",             // auto | light | sepia | dark | night
  gurFont: "Gurbani Akhar Heavy",
  gurWeight: 400,
  textScale: 1,
  translitScale: 1,
  translationScale: 1,
  align: "center",
  measure: 40,               // reading column width, in rem

  /* what shows under each line */
  larivaar: false,
  transliteration: true,
  translationEn: true,
  translationEnAlt: false,
  translationPa: true,
  showAttribution: false,

  /* window */
  sidebarWidth: 248,
  listWidth: 372,
  sidebarVisible: true,
  listVisible: true,
  keyboardRef: false,        // the on-screen keyboard legend

  /* reading */
  autoScrollSpeed: 30,

  /* projector — deliberately its own set of preferences.
   * A hall wants larger type, fewer streams under each line and a different
   * background from a desk; sharing the reader's settings would mean redoing
   * them every time you plugged in a projector. */
  projPreset: "black",
  projBg: "#000000",
  projInk: "#FFFFFF",
  projFont: "Gurbani Akhar Heavy", // the Gurmukhi face on the projector
  projWeight: 400,           // 400 regular · 500 medium · 700 bold
  projTlScale: 1,            // each stream under the line, relative to the
  projEnScale: 1,            // size the Gurbani was fitted at
  projPaScale: 1,
  projScale: 1,              // fraction of the stage the text may fill
  projAlign: "center",
  projTranslit: true,
  projEn: true,
  projPa: false,
  projLarivaar: false,
  projCaption: true,         // the small "Ang 917 · 12 of 40" line
  projClickNav: true,        // click the stage to change lines
  projClickLayout: "corners",// corners: bottom-left back, bottom-right next
                             // sides:   left third back, the rest next
  projClickHint: true,       // a faint ‹ › where the pointer is, and a pulse on click
  projBar: false,            // the ↑ ↓ ◐ ✕ buttons at the top, on pointer move
  projSideOpen: true,
  projSideWidth: 400,
  projTab: "lines",
  projKeyboard: true,

  /* collections */
  favourites: [],
  saved: [],
  lastRead: null,
  history: [],
  progress: {},
  baniSort: "category",
  searchMode: "anywhere",
});

/* How long a shabad stays in Recent. Long enough to cover a diwan and the
 * drive home; short enough that it is a working set, not an archive. */
export const HISTORY_MS = 24 * 60 * 60 * 1000;
const HISTORY_MAX = 40;

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const saved = { ...DEFAULTS, ...JSON.parse(raw) };
    /* Every preference is saved, the default font included - so changing the
       default alone would change nothing for anyone who has used the app.
       Someone still on the old default, Sant Lipi, moves to the new one once;
       anyone who picked another face keeps it. */
    if ((saved.prefsVersion || 1) < 2) {
      for (const k of ["gurFont", "projFont"]) {
        if (saved[k] === "Sant Lipi") saved[k] = DEFAULTS[k];
      }
      saved.prefsVersion = PREFS_VERSION;
      // Written back at once, so what is stored agrees with what is shown.
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* blocked */ }
    }
    return saved;
  } catch {
    return { ...DEFAULTS };
  }
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full or blocked */ }
}

export const store = {
  get all() { return state; },
  get(k) { return state[k]; },

  set(k, v) {
    if (state[k] === v) return;
    state = { ...state, [k]: v };
    persist();
    emit(k);
  },

  update(patch) {
    state = { ...state, ...patch };
    persist();
    emit(Object.keys(patch));
  },

  toggle(k) { this.set(k, !state[k]); },

  /* --- favourites ------------------------------------------------------ */
  isFavourite(id) { return state.favourites.includes(id); },
  toggleFavourite(id) {
    const favs = state.favourites.includes(id)
      ? state.favourites.filter((f) => f !== id)
      : [...state.favourites, id];
    this.set("favourites", favs);
    return favs.includes(id);
  },

  /* --- saved ------------------------------------------------------------ */
  isSaved(id) { return state.saved.some((s) => s.id === id); },
  toggleSaved(entry) {
    const exists = state.saved.some((s) => s.id === entry.id);
    this.set("saved", exists
      ? state.saved.filter((s) => s.id !== entry.id)
      : [{ ...entry, at: Date.now() }, ...state.saved]);
    return !exists;
  },

  /* --- history ----------------------------------------------------------
   * What was opened in the last 24 hours, newest first, one entry per shabad.
   * Re-opening something moves it to the top rather than adding a duplicate,
   * because during a diwan the same shabad often comes back.
   */
  pushHistory(entry) {
    const key = `${entry.type}:${entry.id}`;
    const now = Date.now();
    /* Opened again without a line in mind - from a bani list, or handed back
       by the projector - keeps the line it was found by. The entry is named
       by the searched line; losing it to the shabad's first line the next
       time it is touched would make Recent forget what was looked for. */
    const had = (state.history || []).find((h) => h.key === key);
    if (entry.focusLine == null && had && had.focusLine != null) {
      entry = { ...entry, focusLine: had.focusLine,
                gurmukhi: had.gurmukhi, gurmukhiAscii: had.gurmukhiAscii };
    }
    const next = [
      { ...entry, key, at: now },
      ...(state.history || []).filter(
        (h) => h.key !== key && now - (h.at || 0) < HISTORY_MS),
    ].slice(0, HISTORY_MAX);
    this.set("history", next);
  },

  recentHistory() {
    const now = Date.now();
    return (state.history || []).filter((h) => now - (h.at || 0) < HISTORY_MS);
  },

  clearHistory() { this.set("history", []); },

  /* --- reading position -------------------------------------------------
   * Stored as the index of the topmost visible line, never a pixel offset:
   * pixels stop meaning anything the moment type size, the measure or a
   * translation toggle reflows the page. A line index survives all of those.
   */
  getProgress(key) { return state.progress?.[key] || null; },
  setProgress(key, line) {
    const cur = state.progress?.[key];
    if (cur && cur.line === line) return;
    const next = { ...state.progress, [key]: { line, at: Date.now() } };
    const keys = Object.keys(next);
    if (keys.length > 60) {
      keys.sort((a, b) => (next[b].at || 0) - (next[a].at || 0));
      for (const k of keys.slice(60)) delete next[k];
    }
    this.set("progress", next);
  },

  /* --- resets ------------------------------------------------------------ */
  resetAppearance() {
    const keep = (({ favourites, saved, lastRead, history, progress,
                     sidebarWidth, listWidth }) =>
      ({ favourites, saved, lastRead, history, progress,
         sidebarWidth, listWidth }))(state);
    state = { ...DEFAULTS, ...keep };
    persist();
    emit("*");
  },

  resetEverything() {
    state = { ...DEFAULTS };
    persist();
    emit("*");
  },

  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

function emit(keys) {
  const changed = Array.isArray(keys) ? keys : [keys];
  listeners.forEach((fn) => fn(state, changed));
}

/* --- applying preferences to the document ------------------------------- */
const media = window.matchMedia("(prefers-color-scheme: dark)");

/* `ascii: true` marks the Gurbani Akhar faces. They are legacy fonts: the text
 * they draw is Latin letters ("siq nwmu") mapped to Gurmukhi shapes, so a line
 * shown in one of them must be given its gurmukhi_ascii text, never Unicode -
 * see script.js. Everything that is not scripture stays in a Unicode face. */
export const FONTS = [
  { value: "Gurbani Akhar Heavy", label: "Gurbani Akhar Heavy", note: "SikhiToTheMax's", ascii: true },
  { value: "Gurbani Akhar", label: "Gurbani Akhar", note: "Lighter", ascii: true },
  { value: "Gurbani Akhar Thick", label: "Gurbani Akhar Thick", note: "Bolder", ascii: true },
  { value: "Sant Lipi", label: "Sant Lipi", note: "Built for Gurbani" },
  { value: "Mukta Mahee", label: "Mukta Mahee", note: "Even and modern" },
  { value: "Noto Sans Gurmukhi", label: "Noto Sans", note: "Wide and plain" },
  { value: "Tiro Gurmukhi", label: "Tiro", note: "Traditional, calligraphic" },
];
/* A face that has since been removed from the list (Anek, replaced by Tiro)
 * must not survive as a saved choice: its file is gone, and the text would
 * silently fall back to whatever the system has. Checked here rather than in
 * load(), which runs before FONTS exists. */
for (const k of ["gurFont", "projFont"]) {
  if (!FONTS.some((f) => f.value === state[k])) state = { ...state, [k]: DEFAULTS[k] };
}

export const WEIGHTS = [
  { value: 400, label: "Regular" },
  { value: 500, label: "Medium" },
  { value: 700, label: "Bold" },
];
export const THEMES = [
  { value: "auto",  label: "Auto",  bg: "linear-gradient(135deg,#fff 50%,#0C1524 50%)", fg: "#7FA8E8" },
  { value: "light", label: "Light", bg: "#FFFFFF", fg: "#12294B" },
  { value: "sepia", label: "Sepia", bg: "#FBF4E6", fg: "#3B2E1B" },
  { value: "dark",  label: "Dark",  bg: "#0C1524", fg: "#EEF3FA" },
  { value: "night", label: "Night", bg: "#000000", fg: "#C8D2E0" },
];

/* Projector palettes.
 *
 * Not the reader's themes. A projector is a lamp: what looks like a rich navy
 * on a monitor washes out on a screen three metres wide, and white-on-black
 * carries to the back of a hall in a way nothing else does. These are picked
 * for that room, and any of them can be overridden per colour. */
export const PROJ_PRESETS = [
  { id: "black", label: "Black",  bg: "#000000", ink: "#FFFFFF" },
  { id: "navy",  label: "Navy",   bg: "#0A1428", ink: "#F4E6C0" },
  { id: "ink",   label: "Ink",    bg: "#10131A", ink: "#EFC96E" },
  { id: "paper", label: "Paper",  bg: "#FFFFFF", ink: "#12294B" },
  { id: "sepia", label: "Sepia",  bg: "#F6ECD8", ink: "#3B2E1B" },
];

/* Is a colour dark enough to want light furniture on top of it? Relative
 * luminance, so it holds for the custom colours too and not just the presets. */
export function isDarkColour(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return true;
  const n = parseInt(m[1], 16);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(((n >> 16) & 255) / 255)
          + 0.7152 * lin(((n >> 8) & 255) / 255)
          + 0.0722 * lin((n & 255) / 255);
  return L < 0.4;
}

export const resolveTheme = (pref = state.theme) =>
  pref !== "auto" ? pref : (media.matches ? "dark" : "light");

export function applyTheme() {
  document.documentElement.setAttribute("data-theme", resolveTheme());
}

export const isAsciiFont = (name) => !!FONTS.find((f) => f.value === name)?.ascii;

/* Two faces at once. --gur-ascii-font draws scripture when the chosen face is
 * a Gurbani Akhar one; --gur-font draws every other piece of Gurmukhi - the
 * Punjabi translation, the search echo, the keyboard - which is Unicode and
 * which an ASCII font would turn to nonsense (its "(" is not a bracket). */
export function fontVars(name) {
  const ascii = isAsciiFont(name);
  return { unicode: `"${ascii ? "Sant Lipi" : name}"`,
           ascii: `"${ascii ? name : "Gurbani Akhar Heavy"}"` };
}

export function applyVars() {
  const r = document.documentElement.style;
  const f = fontVars(state.gurFont);
  r.setProperty("--gur-font", f.unicode);
  r.setProperty("--gur-ascii-font", f.ascii);
  r.setProperty("--gur-weight", String(state.gurWeight));
  r.setProperty("--reader-scale", String(state.textScale));
  r.setProperty("--translit-scale", String(state.translitScale));
  r.setProperty("--translation-scale", String(state.translationScale));
  r.setProperty("--reader-align", state.align === "start" ? "start" : "center");
  r.setProperty("--reader-measure", `${state.measure}rem`);
  r.setProperty("--sidebar-w", `${state.sidebarWidth}px`);
  r.setProperty("--list-w", `${state.listWidth}px`);
}

media.addEventListener?.("change", () => { if (state.theme === "auto") applyTheme(); });

store.subscribe((_s, keys) => {
  if (keys === "*" || keys.includes("theme")) applyTheme();
  if (keys === "*" || ["textScale", "translitScale", "translationScale", "align",
       "gurFont", "gurWeight", "measure", "sidebarWidth", "listWidth"]
       .some((k) => keys.includes(k))) applyVars();
});
