/* Drawing a line of scripture in the right encoding for the chosen face.
 *
 * The default face, Gurbani Akhar (SikhiToTheMax's), is a legacy font: it has
 * no Gurmukhi characters at all. Its text is Latin letters - "siq nwmu" - and
 * the font draws them as ਸਤਿ ਨਾਮੁ. So the same line exists twice in the data,
 * and which one goes on screen depends on the face:
 *
 *   Gurbani Akhar     gurmukhi_ascii, in .gur.asc
 *   any other face    the Unicode text, in .gur
 *
 * The ASCII text must never leave the screen as if it were the words. Two
 * things would otherwise carry it off:
 *
 *   Screen readers would spell out "s i q  n w m u". The visible ASCII is
 *   hidden from them, and a visually hidden copy of the Unicode is read instead.
 *
 *   Copying a selection would put "siq nwmu" on the clipboard. A copy handler
 *   swaps every Gurbani Akhar line in the selection for its Unicode.
 */

import { store, isAsciiFont } from "./store.js";
import { toLarivaar } from "./data.js";

/**
 * Put a line into `node`. `font` defaults to the reader's face; the projector
 * passes its own. A line with no ASCII text (two in the whole corpus) falls
 * back to Unicode in the Unicode face rather than showing nothing.
 */
export function setGur(node, uni, ascii, { font = store.get("gurFont"), larivaar = false } = {}) {
  const useAscii = isAsciiFont(font) && !!ascii;
  const lv = (t) => (larivaar ? toLarivaar(t || "") : (t || ""));
  node.classList.toggle("asc", useAscii);
  if (!useAscii) {
    node.textContent = lv(uni);
    delete node.dataset.uni;
    return node;
  }
  const seen = document.createElement("span");
  seen.setAttribute("aria-hidden", "true");
  seen.textContent = lv(ascii);
  const read = document.createElement("span");
  read.className = "gur-sr";
  read.textContent = lv(uni);
  node.replaceChildren(seen, read);
  node.dataset.uni = lv(uni);
  return node;
}

/** The sample shown on a font's own tile or row in a font picker. */
export const fontSample = (font) => (isAsciiFont(font) ? "siq nwmu" : "ਸਤਿ ਨਾਮੁ");

/* --- copying -----------------------------------------------------------------
 * When a selection touches any Gurbani Akhar line, rebuild the copied text from
 * the selection with each such line replaced by its Unicode. Block elements
 * become line breaks, so copying three lines gives three lines. */
document.addEventListener("copy", (e) => {
  const sel = document.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const frag = sel.getRangeAt(0).cloneContents();
  const touched = frag.querySelector?.(".asc") ||
    sel.anchorNode?.parentElement?.closest(".asc");
  if (!touched) return;

  // A selection entirely inside one line clones only text, not its element.
  const single = sel.anchorNode?.parentElement?.closest(".asc");
  if (single && single === sel.focusNode?.parentElement?.closest(".asc")) {
    e.clipboardData.setData("text/plain", single.dataset.uni || "");
    e.preventDefault();
    return;
  }
  frag.querySelectorAll(".asc").forEach((n) => { n.textContent = n.dataset.uni || ""; });
  frag.querySelectorAll(".gur-sr").forEach((n) => n.remove());
  frag.querySelectorAll("div, p, li, h1, h2, h3").forEach((n) => n.append("\n"));
  e.clipboardData.setData("text/plain",
    frag.textContent.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim());
  e.preventDefault();
});
