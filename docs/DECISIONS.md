# Decisions and defects

The non-obvious calls, and the bugs that were found by measuring rather than
by looking. Recorded because in every case the wrong version *looked* fine.

Related: [GURMUKHI](GURMUKHI.md) and [DATASET](DATASET.md) for the material
several of these concern · [DESKTOP](DESKTOP.md) for the interface ones ·
[ARCHITECTURE](ARCHITECTURE.md) for the rules they produced.

## Corpus

### `/banis` numbers verses in a different id space from `/angs`

The worst bug in the project, and it was invisible.

BaniDB's bani endpoint returns a `verseId` for every line. So does the ang
endpoint. They are **not the same numbering**: bani verse 12 is the ੴ line,
while ang verse 12 is something else entirely. Merging them on id attached the
wrong translation to roughly 25,000 lines — text that read perfectly, just
against the wrong verse.

Caught by spot-checking a rendered shabad against the upstream API: verse 354
showed the translation for a different line.

Measured across the whole corpus: **25,688 of 25,697 bani lines disagreed**
with the ang corpus; the 9 that agreed did so by coincidence.

Bani lines therefore keep their own text and translations, and the upstream id
is stored under the deliberately unambiguous name `banidb_bani_verse_id`.
`harness verify` asserts the two spaces stay apart.

### Derived columns are derived once, from settled text

Search columns were originally merged field by field along with everything
else. But an empty derived value is a *real answer* — a line of pure
punctuation genuinely has no first letters — and merging let one record's
index be filled in from a different record's text.

They are now computed in one pass at the end of `build()`, from each verse's
final text.

### Upstream quirks are kept, not cleaned

Two blank lines in Dasam Bani, one line with a stray space mid-word, one that
tokenises differently in the Unicode and ASCII columns. All kept as published
and reported by `verify`. Silently fixing a source makes it stop matching the
source, and the next person to compare would find a discrepancy with no
explanation.

## Search

### `LIKE` is case-insensitive; in Gurmukhi ASCII, case is the letter

`j` is ਜ and `J` is ਝ. SQLite's `LIKE` folds them together, so the API returned
81 matches for `jkr` where the truth is 78 — the extra three began ਝਕਰ.

Now `GLOB`, which compares byte for byte, matching BaniDB's own `LIKE BINARY`.

### The index is one string, not 142,000 rows

Splitting the index file into parsed rows would allocate well over a million
small strings and tens of megabytes — on a phone. It is held as a single blob
scanned with `indexOf`, which is native and allocation-free, plus an offset
table; only the handful of rows about to be drawn are sliced out.

### Matching is always "anywhere"

Offering "from the start" as a choice mostly made people choose wrong: someone
searching by remembered letters rarely knows whether the phrase begins the
line. Anywhere is a superset, so nothing is lost by not asking.

## Interface

### Panes must be height-constrained, or nothing inside them scrolls

`min-height: 100dvh` lets the frame grow to its content, so the *document*
scrolls and any handler watching a pane's scroll never fires. The shell uses a
fixed `100dvh` grid with `overflow: hidden`, and every scrolling child carries
`min-height: 0` so a flex item will actually shrink far enough to scroll.

### A popover that closed when the app reflowed

Close-on-scroll had a second, worse failure. Dragging the text-size slider
changes a CSS variable, the document reflows, the reader's scroll container
fires a scroll event — and the panel closed mid-drag, so the size could not be
adjusted at all. Close-on-scroll is gone entirely: a full-screen scrim sits
under the panel, so the page cannot be scrolled by hand while one is open, and
the only scrolling it ever caught was the app's own.

### A popover that closed on its own scroll

The panel closed on any scroll event, registered in the capture phase so it
would notice the page moving out from under its anchor. But capture sees
scrolls from *every* element, including the panel itself — so scrolling the
settings panel closed it, and a panel taller than the screen could not be read
at all. It now ignores scrolls originating inside itself.

The placement was wrong too: it was positioned first and capped at a fixed
74vh, which could leave the top of a long panel above the viewport with no way
to scroll back. It now measures the space above and below its anchor, picks
the larger, and caps its height to that.

### An absolutely positioned child needs a positioned parent

The reading-progress bar is `position: absolute` inside the reader pane, but
the pane had no `position`, so it resolved against the viewport and stretched
the full width of the window — across both sidebars, reporting on a pane it
was not in.

### The bani id key depends on where the record came from

The local API returns the database column `bani_id`; BaniDB's own payload calls
the same thing `baniID`. Reading only `baniID` meant the curated English names
silently never matched, and the reader fell back to raw transliteration —
"japujee saahib" in the title bar while the list beside it said "Japji Sahib".
Both are accepted now.

### `requestAnimationFrame` does not fire in a background tab

The splash was gated on rAF and sat there until its ceiling expired whenever
the tab was not frontmost — exactly what happens when someone opens a shared
link in a new tab. Anything that must complete now runs on a timer. The jump
to a searched line had the same fault.

### `scrollTo({behavior: "auto"})` is not instant

`auto` means "use the CSS `scroll-behavior`", which is `smooth` here. The
reader slid slowly through an entire shabad to reach the searched line, and in
a background tab never arrived. Smooth is switched off around the jump.

### A saved shabad is kept against its searched line

It was kept against its first line, which for most shabads is the
raag-and-mehla heading — the same words across hundreds of shabads, useless as
a label. Now it records the line the reader actually came for.

### Gold is tuned per theme

The bright gold that reads as luxurious on navy measures **3.8:1 on white** —
under the 4.5:1 small text needs, and the tab label is 10px. Light and sepia
get a deeper antique gold at 4.6:1 and 5.2:1; dark and night keep the bright
one at 11.5:1 and 12.1:1.

## Method

Two habits did most of the work.

**Measure instead of assuming.** The Unicode-to-ASCII letter table was derived
by aligning both columns across 136,231 lines rather than written from
knowledge — and every entry held for 100% of occurrences. The font was chosen
by rendering the same line in four candidates and looking. The gold was chosen
by computing contrast ratios.

**Verify by a second, independent route.** The first-letter index is derived a
second time, from the other encoding, by different code; the two must agree on
all 142,403 lines. That check is what would catch a subtle regression in
either path, and neither path validates itself.

## Projector mode

**Awaiting `requestFullscreen()` can hang forever.** `enter()` awaited it
before drawing the first slide. Inside an embedded browser view the promise
neither resolves nor rejects, so the glass panel appeared and the stage stayed
blank — with no error anywhere, because nothing threw. Full screen is now
requested and not awaited. *Anything on the far side of an `await` is only as
reliable as the promise in front of it, and a permission-gated browser API is
not a reliable promise.*

**An absolutely positioned child measures against the padding box.** The
type-fitting works by laying out a hidden twin of the slide and binary
searching its size. The twin used `left: 0; right: 0`, which resolves against
the container's padding box — wider than the content box the real slide gets.
Every size it approved overflowed the bottom of the screen. Its width is now
set from JS to the measured content width.

**`.gur` carries the app theme's colour into a mode that is not the app.**
`.gur { color: var(--gurbani) }` is right everywhere else and wrong here: the
presenter picks the projector's two colours themselves, so near-white Gurmukhi
appeared on the white Paper background. `.proj .gur { color: inherit }`.

**Line zero is the raag heading, again.** Recent listed its first entry as
`ਧਨਾਸਰੀ ਮਹਲਾ ੫ ॥` — the heading that sits above hundreds of shabads and so
identifies none of them. The same defect Saved had on the phone, in a new
place, which is why the fix this time is a shared `nameLine()` in `record.js`
rather than a third copy of the same guard.

**Picking a shabad left the keyboard in the search field.** After Enter on a
result, focus stayed in the field: → moved its caret, Space typed into it,
`S` typed an "s", and the slideshow received nothing — on screen it looked as
though the arrow keys had simply stopped working. Hiding the panel hid the
field but not its grip on the keyboard. Every pick now hands focus back to
the projector, closing the panel moves focus out *before* the panel turns
`inert`, and clicker keys pass through fields regardless. *Whoever holds focus
holds the keyboard; a mode driven by keys has to decide that explicitly
rather than inherit it from whatever was clicked last.*

**Two identifiers, one name, two bugs.** The new panel pull-tab was first
called `toggle` — already the name of the Look tab's switch-row builder, so
the module failed to parse and projector mode vanished entirely — and then
given the class `pj-toggle`, already the class of those same switch rows, so
the pull-tab inherited their layout and lost its icon. It is `sideToggle` and
`.pj-pull`. The first slipped past a syntax check because `node --check`
silently passes ES modules with errors in them; parsing with
`--input-type=module` catches it.

## Offline

**Every deploy would have deleted the offline copy.** The service worker's
activate step deleted every cache except the current build's. Harmless while
caches only held the shell; fatal once a user could download 113 MB on
purpose, because the next CSS change would have thrown it away. The offline
copy now lives in a cache named for the corpus, and activate deletes only this
app's own old shell caches.

**Two apps on one origin deleted each other's caches.** On GitHub Pages the
phone app and this one share `singhgursahib0007.github.io`, and an origin has
one Cache API. Both service workers deleted "everything that is not mine", so
each app's update wiped the other's caches. Each now matches only its own
names — and the phone app's had to be a pattern, `gurbani-<YYYYmmdd-HHMMSS>`,
because a plain `gurbani-` prefix would also have matched `gurbani-studio-…`.

**`replaceChildren`, like `append`, renders `false`.** The offline panel built
its children as `cond && el(...)`, and a literal "false" appeared above the
Download button. The same trap the phone app hit with `append` early on; the
fix is the same filter.

**The corpus version had to ignore the build.** A version stamped per build
would ask everyone to re-download 100 MB on every deploy. It is a hash of the
packs' own hashes, and two separate builds of the same corpus were checked to
produce the same one.

**`caches.open()` creates what it opens.** Checking how much of the offline
copy was already stored opened its cache by name — which creates the cache if
it is missing. So merely opening Settings left an empty cache behind for
people who had never downloaded anything, and Remove was undone by the status
check that followed it. Progress is now read only from a cache that
`caches.has()` says exists.

**The projector's arrows depended on which browser you used.** After the
first keyboard fix, whether ← and → moved the slides still depended on where
focus happened to sit — and Chrome moves focus to a clicked button while Safari
and Firefox on the Mac do not. Entering projector mode left focus in the app
behind it ("Search banis", focused on page load), where it was invisible and
still counted as typing, and the panel's search field kept ← and → for its
caret. Tested as a matrix of starting focus × ways to open and close × both
browsers' focus behaviour: 12 and 14 of 36 failed. Entering now takes focus,
fields that cannot be seen never count as typing, and ← → ⇞ ⇟ always reach the
slides. *A keyboard-driven mode must own its keys outright; inheriting them
from whatever was clicked last makes it browser-dependent.*

**Refitting on a timer assumed the animation had finished.** A ResizeObserver
on the stage replaced it — see [PROJECTOR](PROJECTOR.md).

**`scrollIntoView()` scrolls every ancestor, and `overflow: hidden` is still
scrollable.** Keeping the current line visible in the projector's Lines list
dragged the whole projector sideways whenever the panel was closed, because the
closed panel sits just past the edge and `hidden` leaves the box a scroll
container. Each arrow press slid the stage 393 px left and put the "closed"
panel back on screen. `overflow: clip`, and lists that scroll only themselves.
*A test that checks state but not pixels passes while the screen is broken*:
the earlier ones checked the line number and focus, both correct throughout.

**Click areas need clear ground.** Adding click-to-navigate put "previous" in
the bottom-left — where the projector's own control bar already lived, visible
whenever the mouse moves, which is always the case when clicking. The test's
"previous" click landed on Blank, and the screen went dark. The bar moved to
the top centre, and the test now sweeps every point of both areas for buttons.

## Gurbani Akhar as the default

**"The font is missing on many shabads."** After the switch it showed on some
shabads and not others, and the ones without it were exactly the ones opened
before the change. Two caches were serving copies with no Gurbani Akhar
spelling in them. `/data` is sent as immutable for a year, but the file names
never change. And the service worker answered from the oldest offline
download first. Fresh test profiles have neither, which is why every check
passed. Corpus files are now asked for with the corpus version on the URL, and
the worker prefers the download of that version — see
[DEPLOY](DEPLOY.md#vercel) and [OFFLINE](OFFLINE.md#versioned-by-the-texts-not-by-the-build).
The test now plants a stale old download first, and fails if it is drawn.

**A legacy font as the default face.** SikhiToTheMax's Gurbani Akhar Heavy was
made the default at the user's request, knowing it is not a Unicode font and
carries no licence. The cost is a second encoding everywhere scripture is
drawn — the search index grew from 4.6 to 6.9 MB gzipped, the offline copy from
25 to 31 MB — and the care in [GURMUKHI](GURMUKHI.md#fonts) to keep that
encoding on the screen only: copying and screen readers still get Unicode.

**Changing a default changes nothing for anyone who has used the app.** Every
preference is saved, the default font included, so a new default alone would
have reached only new visitors — not the person who asked for it. A one-time
migration moves a saved Sant Lipi to Gurbani Akhar Heavy, and writes it back
at once; anyone who had picked another face keeps it. The first version
migrated in memory only, so the screen was right and storage said otherwise
until the next settings change; the test that checked storage, not the screen,
caught it.

