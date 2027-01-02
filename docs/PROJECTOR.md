# Projector mode

For the person at the back of the diwan hall with a laptop and an HDMI cable.

Related: [DESKTOP](DESKTOP.md) for the app around it ·
[GURMUKHI](GURMUKHI.md) for what the on-screen keyboard is typing ·
[DECISIONS](DECISIONS.md) for the reasoning behind several choices here ·
[ARCHITECTURE](ARCHITECTURE.md) for where this sits in the app.

## The premise

**This screen is the screen the sangat is looking at.** There is no second
operator window and no second display assumed, because the ordinary setup is a
laptop mirrored to a projector. Everything the operator needs therefore has to
live on the same display without spoiling it.

That single constraint explains almost every decision below.

<img alt="Projector mode with the Lines tab: one line of Gurbani filling the stage, the glass panel on the right listing every line with the current one marked" src="assets/projector-lines.png">

The stage takes all the width it can have; the glass panel on the right slides
away with `S`.

Enter from the **gold button at the top of the sidebar** — above Find, on its
own, because it is not another place to go but the one control that hands the
whole screen to a hall. Also `P`, `⌘⇧P`, the button in the reader bar, or the
command palette. Leave with **`Esc`**.

## Keys

Bound for a presentation clicker, not for a keyboard enthusiast. A clicker
sends *one* of arrows or page up/down and you do not get to choose which, so
all of them advance.

| Key | Does |
|---|---|
| `→` `↓` `Space` `⇟` `⏎` | Next line |
| `←` `↑` `⇞` `⌫` | Previous line |
| `Home` `End` | First line, last line |
| `B` | Blank the screen |
| `S` | Show or hide the panel |
| `1` – `5` | Lines · Banis · Search · Recent · Look |
| `/` or `⌘K` | Jump to search, with what was typed selected |
| `+` `−` | Text size |
| `L` | Larivaar |
| `F` | Browser full screen |
| `Esc` | Leave projector mode — or, in a search field, clear it; again, back to the slides |
| Click bottom-left / bottom-right | Previous / next line — see [Mouse](#mouse) |
| Press the scroll wheel | Next line, from anywhere on the stage |

**`B` is not decoration.** Between shabads, during ardaas, when someone walks
in front of the beam — a presenter needs one key that makes the screen go away
without losing their place. Advancing un-blanks, so there is no way to get
stuck behind it.

It does not blank to nothing. A screen that goes empty mid-diwan reads as a
fault — a dead laptop, a dropped cable — and people look at the technology
instead of away from it. So `B` leaves **ਵਾਹਿਗੁਰੂ** where the Gurbani was, at
half strength: quiet enough to be a rest, present enough that the screen is
plainly still working.

## Type is fitted once per shabad, not once per line

The obvious implementation sizes each line to fill the screen. It is wrong.
Every advance would change the type size, and from the back of a hall that
reads as a fault rather than as a feature.

So the size is **the largest at which the longest line of this shabad still
fits**, and it then holds for every line of that shabad. Advancing changes the
words and nothing else.

Measuring all 385 lines of Japji Sahib on open would be wasteful, so the three
heaviest are measured and the smallest of the three answers wins. Weight is
the length of everything that will actually be drawn — Gurmukhi, and whichever
of the transliteration and translations are switched on — because that is what
drives height.

The measuring itself is a hidden twin of the slide, laid out for real at the
same width and wrapping the same way, binary-searched over eleven steps.

> **The bug this had.** The twin is absolutely positioned, and an absolutely
> positioned child resolves `left`/`right` against its container's **padding**
> box, not its content box. It measured wider than the real slide could ever
> be, approved sizes that then overflowed the bottom of the screen, and did it
> invisibly. The fix is to set its width from JS to the measured content width.

## Mouse

For an operator with a mouse in hand rather than a keyboard. **Look → Mouse**.

- **Click areas.** By default, the bottom-left of the stage goes back and the
  bottom-right goes forward — each 38% of the width and 45% of the height, so
  a wireless mouse need not aim. The middle and the top do nothing, on
  purpose: a stray click must not skip a line. The other layout, **Left ·
  Right**, is the e-reader convention: the left third goes back, anywhere else
  forward. The areas are the stage only; the panel is never under them.
- **Pressing the scroll wheel** goes forward from anywhere on the stage —
  there is nothing to aim at with a finger on the wheel. *Rolling* it does
  nothing, so a nudge while reaching for the mouse cannot skip a line. On
  Windows and Linux the middle press is also stopped from starting autoscroll.
- **Invisible to the hall.** This screen is the hall's screen, so the areas
  are not drawn. A faint ‹ or › appears only where the pointer is and only
  while it moves; a click makes it pulse once so the operator knows it
  landed. Both can be switched off. The pointer itself hides once it rests.
- **Show click areas** outlines and labels both for four seconds. Changing the
  layout, or switching the feature on, does the same, so the new shape is seen
  once.
- One switch, **Click to change lines**, turns all of it off — clicks and the
  wheel — and is remembered.

The areas are drawn by CSS and clicks are hit-tested against those same
rectangles, so there is one definition of where they are, not two that could
drift apart.

**The control bar is off by default.** Previous, next, blank and leave used to
surface over the Gurbani every time the mouse was touched. Every one of them
is also a key (`←` `→` `B` `Esc`), and with click areas the mouse already
changes lines, so the bar was mostly a distraction. **Look → On screen →
Buttons at the top** brings it back.

**The control bar moved because of the click areas.** It used to sit in the bottom-left
corner — inside "previous". A click aimed at going back landed on its Blank
or Leave button instead, so the screen went dark or projector mode closed. It
now sits at the top centre of the stage, a dead zone in the default layout. A
test sweeps both click areas with the pointer active and fails if any point in
them is a button.

## The panel

Glass: `backdrop-filter: blur(34px) saturate(170%)` over a low-alpha fill, a
hairline border and a long shadow. It sits over the stage rather than beside
it, and the stage's right padding animates with it, so nothing is ever hidden
behind it and the text re-centres in what is left.

It has a `@supports not (backdrop-filter)` fallback to an opaque mix of the
presenter's own two colours, because without the blur a translucent panel is
just noise with Gurbani showing through it.

**One control opens and closes it**: a pull-tab at mid-height on the panel's
left edge, which travels with the panel. Open, it shows » on the panel's
edge; closed, it waits on the screen edge showing «, visible only while the
pointer moves. There used to be two — a » in the header to hide, a separate
tab on the screen edge to bring it back — and two controls for one job read
as a bug. `S` does the same from the keyboard.

Drag the panel's left edge to resize, 320–680px. The width persists.

### The five tabs

**Lines** — the default, and the reason the panel exists. Every line of what
is open, current one marked, click to jump. During kirtan the ragi jumps
about; hunting for the line by pressing `→` forty times is not a workflow.

**Banis** — the catalogue, filterable by name, so a bani can be put on the
screen without leaving projector mode. It opens through the same path as
everything else, which means it lands in Recent too.

**Search** — first-letter search with the field at the top, and the field
draws what you type **in Gurmukhi**: type `j` on the keyboard,
see ਜ. The operator types Latin because that is the encoding the index is
built on, but the hall can see this panel and `jmTAq` means nothing to them.
Every keystroke is folded to the index form and redrawn; each letter is one
codepoint, so Backspace removes exactly one letter. Results sit under
it, and the [Gurmukhi keyboard](GURMUKHI.md#the-keyboard) at the bottom.
On by default here, unlike the desktop app, where it is off and the physical
keyboard is the input: a presenter is often clicking, not typing. Each key
shows the Gurmukhi shape with the Latin letter that types it in the corner.
Picking a result loads that shabad **at the line searched for** — not at line
one.

`3`, `/` or a click on the tab selects whatever is already in the field, so
the next search is simply typed over the last one. A **×** in the field clears
it when there is something to clear. Not sure of a letter? Type `_` or `-` in
its place, or press **_ any** — see
[GURMUKHI](GURMUKHI.md#a-letter-you-are-not-sure-of-_-or--).

<img alt="The Search tab: the typed letters echoed in Gurmukhi, one result, and the Gurmukhi keyboard along the bottom with the Latin letter that types each key in its corner" src="assets/projector-search.png">

**Recent** — everything opened in the last 24 hours, newest first, with how
long ago. Long enough to cover a diwan and the drive home; short enough that
it stays a working set rather than an archive. Re-opening something moves it
up rather than adding a duplicate, because the same shabad comes back.

A shabad found by search is listed **by the line that was searched for**, and
opens at that line again — that is the line the operator remembers it by,
not the raag heading or the first line. Opening it later without a line in
mind (from the reader, say) keeps the searched line. Entering and leaving
projector mode records nothing: putting the reader's shabad back on the stage
used to re-record it, which lifted it above what had been opened after it.

**Look** — five palettes chosen for a lamp rather than a monitor, plus a
colour picker for each of the two colours; the **Gurmukhi font** (Gurbani Akhar Heavy by
default, or Mukta Mahee, Noto Sans or the calligraphic Tiro — each tile set in the face it
names); **weight** (regular, medium, bold — a heavier face carries further
through a lamp than a larger light one); **a size for each kind of text**;
alignment; and toggles for transliteration, English, Punjabi, larivaar and the
caption.

The sizes are not independent in the way four font-size boxes would be, and
deliberately so. Gurbani is a share of the screen — 100% ("Fill") is as large
as this shabad allows. Transliteration, English and Punjabi are each 50–200%
of their usual ratio to it. Because the fit measures everything that will be
drawn, raising the English shrinks the Gurbani just enough that the whole
slide still fits: on a projector nothing may fall off the bottom, so a
larger translation has to be paid for somewhere, and the fit pays for it
automatically.

Look also carries the **Offline** control — the same one as in Settings —
because the hall is where a missing connection is found out. See
[OFFLINE](OFFLINE.md).

The weight applies to the projected line, not to the panel's own lists and not
to the reader behind — the control means "the Gurbani on the screen".

## Colours are not the app's themes

A projector is a lamp. What reads as a rich navy on a monitor washes out on a
screen three metres wide, and white-on-black carries to the back of a hall in
a way nothing else does. So the palettes here are their own set — Black, Navy,
Ink, Paper, Sepia — and either colour can be overridden.

The furniture follows: the panel's glass, hairlines and hover states are
alphas that flip between white and black depending on whether the chosen
background is dark, computed from its **relative luminance** so it holds for
custom colours too and not only the five presets.

> **The bug this had.** `.gur` sets `color: var(--gurbani)` from the *app*
> theme. Inside projector mode that is the wrong colour by definition — near
> white Gurmukhi in the panel, on the Paper background, invisible. `.proj .gur
> { color: inherit }` hands every part of the panel back to the presenter's
> own ink.

## Preferences are its own set

`projBg`, `projInk`, `projFont`, `projWeight`, `projScale`, `projTlScale`,
`projEnScale`, `projPaScale`, `projTranslit`, `projEn`,
`projPa`, `projLarivaar`, `projCaption`, and the panel's own state — all
separate from the reader's.

A hall wants larger type and fewer streams under each line than a desk does.
Sharing one set of settings would mean redoing them every time the laptop is
plugged into a projector, which is the moment you have least time.

## Leaving full screen does not leave projector mode

[Immersive reading](DESKTOP.md#immersive-reading) ties the two together, and
that is right for immersive: it exists to remove the window.

Projector mode does not. A presenter may well have the browser on a second
display, sized how they want it, with no interest in the browser's own full
screen. So `fullscreenchange` is not wired to an exit here. `Esc` and the
close button are the ways out, and `F` toggles full screen on its own.

> **The bug this had.** `enter()` used to `await requestFullscreen()` before
> drawing anything. In an embedded browser view that promise never settles —
> it does not reject, it simply hangs — so the panel appeared and the stage
> stayed blank forever. Full screen is now requested and not awaited: getting
> the words up is the job, and the window chrome can catch up on its own.

## Handing back to the reader

Whatever was moved to while presenting is what the reader shows on exit. If
you searched your way to Ang 681 in front of the sangat, closing the projector
leaves you on Ang 681, not back where you started.

## The keyboard always comes back to the slides

The worst bug this mode had: after picking a shabad from Search, **the arrow
keys stopped working**. Focus stayed in the search field, so → moved a text
caret, Space typed a space, and `S` typed an "s" — the slideshow heard none
of it. Collapsing the panel made it worse, not better: the field was now
hidden inside the panel and still taking every key. Safari makes it more
likely still, because clicking a button there does not move focus at all.

The rule now is that **choosing something hands the keyboard back**. Picking
a result, a bani, a recent entry or a line moves focus to the projector
itself (`tabindex="-1"`, so it can hold focus without joining the Tab order).
Closing the panel does the same *before* the panel goes `inert`, rather than
trusting each browser's idea of what happens to focus inside an inert subtree
— Chrome moves it to the body, Safari may leave it where it was. Clicking the
projected line is the universal way to get the keyboard back. And `⇞` `⇟` —
what a clicker sends — reach the slides even while a field has focus, since
they do nothing in a one-line field anyway.

### And it does not depend on what has focus

The fix above was not enough, and the second round of this bug shows why.
Whether the arrows worked still depended on *where keyboard focus happened to
be*, and that differs by browser: Chrome moves focus to a button you click,
Safari and Firefox on the Mac do not. Two places held it without anyone seeing:

- **The app behind the projector.** "Search banis" is focused when the page
  loads, and entering projector mode never took focus from it. In Safari the
  arrows then went into an invisible text box whenever the panel was open, and
  `S` typed an "s" into it instead of closing the panel.
- **The panel's own search field.** Even visible, it took ← and → for its text
  caret, so after typing a search the arrows did not move the slides.

So now: entering projector mode takes the keyboard; a text field in the app
behind never counts as typing, because it cannot be seen; and **← → ⇞ ⇟ always
move the slides**, even from inside the search field — which loses nothing,
since the field redraws its letters and puts the caret at the end on every
keystroke anyway. In a field, `Esc` clears it, and `Esc` again hands the
keyboard back to the slides, so `S`, `B` and the number keys work at once.

Tested as a matrix — three starting focuses, six ways to open and close, both
the Chrome and the Safari focus behaviour: 36 of 36 pass, where before 12 and
14 failed. Then again in real, rendering Chrome with trusted mouse and keyboard
input, through the exact sequence reported: open, close, arrows.

### The third round: the panel came back on every arrow press

Reported, precisely: close the panel, press ↓, and the panel is on screen again
— while the pull-tab still shows «, the closed state. The keys *were* changing
the line; what broke was what you saw.

The closed panel is parked just past the right edge with a transform, which
leaves the projector 400 px of width to scroll into. `overflow: hidden` stops a
person scrolling it, but it is still a scroll container that the browser can
scroll. And on every line change the Lines list called `scrollIntoView()` on
the current row — which scrolls *every* scrollable ancestor to reveal it,
including the projector itself. So each arrow press slid the whole projector
393 px left: the Gurbani was cut off, and the "closed" panel was back in view.
Opening the panel appeared to fix it only because, open, there is nothing to
scroll into, so the offset snapped back to zero.

Fixed three ways over: the projector is `overflow: clip`, which is not a scroll
container at all; lists now scroll themselves and nothing else; and focus
inside the panel never scrolls to reveal itself. The arrow keys move the line
and nothing else — they never bring the panel back.

Earlier tests missed this because they checked the line number and where focus
was, not what was drawn. The real-Chrome test now also checks, at every step,
that the projector has not moved and the Gurbani starts on screen: it fails the
previous build three times with a 393 px shift, and passes 22 of 22 now.

## The type refits when the stage really changes size

It used to refit on a fixed 260 ms timer after each open or close, assuming the
slide animation would be over by then. A busy or background window runs timers
while animations stall, and the type was then fitted to the wrong width and
could run off the bottom. A `ResizeObserver` on the stage now refits once its
size has actually settled, which also covers window resizes and full screen.

## A trap: a panel moved by `transform` is still there

Sliding the panel away with `translateX(101%)` moves it out of sight, not out
of the document. It keeps its place in the layout and everything inside it
stays focusable — so pressing `3` for Search with the panel closed focused a
field inside it, the browser scrolled the panel into view to reveal the focus,
and the result *looked* open while the state, the collapse button and the
handle all still said closed.

Two fixes, both needed. Asking for a tab now opens the panel, because asking
for a tab means asking to see it. And the closed panel gets `inert`, which is
what actually takes it out of reach — `transform` and `opacity` never do.

## Where it lives

| | |
|---|---|
| `app/js/views/projector.js` | the whole mode — stage, panel, fitting, keys |
| `app/css/projector.css` | everything scoped under `.proj` |
| `app/js/record.js` | shaping shared with the reader, and `nameLine` |
| `app/js/store.js` | `proj*` preferences, `PROJ_PRESETS`, history |

`record.js` was extracted for this. The reader and the projector show the same
thing in very different ways, and both need a record shaped the same — so the
normalising moved out of the reader rather than being copied into the
projector.

`nameLine()` lives there too: the line to name a record by is **not** line
zero, because for a shabad that is the raag-and-mahalla heading, which appears
above hundreds of shabads and so identifies none of them. Recent showed
`ਧਨਾਸਰੀ ਮਹਲਾ ੫ ॥` for its first entry until this was fixed — the same mistake,
in a new place, that [Saved had on the phone](DECISIONS.md).
