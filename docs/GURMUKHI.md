# The script layer

Everything about search rests on one question: given a line of Gurbani, which
letters would someone type to find it? Getting that wrong is not a rounding
error — it silently returns different lines.

Related: [DATASET](DATASET.md) for the columns this produces ·
[HARNESS](HARNESS.md) for where in the pipeline it runs ·
[DESKTOP](DESKTOP.md) for how the keyboard exposes it ·
[DECISIONS](DECISIONS.md) for the case-sensitivity bug.

Implemented twice on purpose: `harness/gurmukhi.py` builds the index,
`app/js/gurmukhi.js` interprets what the keyboard types. The two agree by
construction, and `harness verify` proves it.

## Two encodings

Gurbani is published in two forms, and both matter.

**Unicode Gurmukhi** — `ਸਿਰ` — logical order. The base letter comes first and
its vowel signs follow, so `word[0]` is always the letter.

**The legacy ASCII font encoding** (AnmolLipi / GurbaniAkhar) — `isr` — visual
order. Characters appear in the order they are *drawn*, so the sihari, which
is drawn to the left of its consonant, is stored **before** it. `word[0]` is
the vowel sign, not the letter.

BaniDB stores both, and its search is defined over the ASCII form. So the
index has to be in ASCII, but must not be *derived* from ASCII.

## First-letter search

The signature feature: type the first letter of each word and the line is
found. ਜਿਨ ਕੈ ਰਾਮੁ ਵਸੈ ਮਨ ਮਾਹਿ is `jkrvmm`.

BaniDB keeps a `FirstLetterStr` column and matches it with `LIKE`. The public
API never returns that column, so the harness recomputes it — **from the
Unicode text, then mapped to ASCII**. Deriving it from the ASCII text directly
would take the sihari in `isr` as the first letter of ਸਿਰ.

Three details settled it, and each was measured rather than assumed.

### A letter you are not sure of: `_` or `-`

Some words open with a letter that is easy to misremember — ਸ or ਸ਼, ਦ or ਧ,
ੳ or ਅ — and one wrong guess finds nothing. Type `_` in its place (or `-`,
the same key without Shift) and any one letter matches there: `jm_Aq` finds
the six lines whose letters are ਜ ਮ, anything, ਅ ਤ, including the `jmTAq`
one. Both fold to `_`, which is what the field shows: ਜਮ_ਅਤ. Neither
character occurs in the index, so neither can be mistaken for a letter.

Plain letters are still found with one `indexOf` over the index string. A
query with a wildcard becomes a regular expression in which `_` is
`[^\n]` — any letter, but never the line break, so it cannot reach into the
next line. A query needs at least one real letter; `__` would match
everything. Under `harness serve` the same query goes to SQLite, where
GLOB's own `?` is exactly this wildcard. The projector's on-screen keyboard
has an **_ any** key for it.

A line is now listed once however many times its letters match. Stepping on
by one character after each match used to count `kkk` twice for `kk`; the
scan now moves on to the next line instead.

### Independent vowels fold to their carrier

Unicode has single codepoints for ਆ ਇ ਈ ਉ ਊ ਏ ਐ ਓ ਔ. The ASCII font writes
them as a carrier letter plus a vowel sign, so the *first letter* is the
carrier — ਉ is written `au`, and its first letter is ੳ.

| Unicode | ASCII | Carrier |
|---|---|---|
| ਆ ਐ ਔ | `A` | ਅ |
| ਇ ਈ ਏ | `e` | ੲ |
| ਉ ਊ | `a` | ੳ |
| ਓ | `E` | precomposed in the font |

This table is not guesswork. It was derived by aligning the Unicode and ASCII
columns of all 136,231 lines word by word: **every entry held for 100% of
occurrences.**

### Subjoined consonants are one character, not two

ੜ੍ਹ and ਪ੍ਰ carry a subjoined consonant: a virama plus a letter in Unicode,
but a *single* character in the ASCII font (`R`, `H`). So a virama and the
letter after it are skipped together. Without this, ਪ੍ਰਸਾਦਿ would index as `r`
rather than `p`.

### `E` exists, and SikhiToTheMax cannot type it

BaniDB indexes ਓ-initial lines under `E`, but STTM's own keyboard has no `E`
key — so those lines cannot be reached by first-letter search there. Our
keyboard adds the key.

## Case is the letter

The single most consequential detail, and it was a real bug here.

In the ASCII encoding, **case distinguishes letters**:

| | | | |
|---|---|---|---|
| `j` = ਜ | `J` = ਝ | `k` = ਕ | `K` = ਖ |
| `t` = ਟ | `T` = ਠ | `d` = ਦ | `D` = ਧ |

SQLite's `LIKE` is case-insensitive for ASCII. The local API used `LIKE`, so
searching `jkr` also returned lines beginning ਝਕਰ — different letters
entirely. Switching to `GLOB`, which compares byte for byte, brought it in
line with the static index and with BaniDB, which uses `LIKE BINARY` for the
same reason. The count went from a wrong 81 to a correct 78.

**If you touch the search SQL: never use `LIKE` on a Gurmukhi column.**

## How the index is checked

[`harness verify`](HARNESS.md#commands) proves it three independent ways:

1. **Reproducible** — recomputing from the stored Gurmukhi reproduces the
   stored column.
2. **Two derivations** — the index is derived a *second* time from the ASCII
   column by a completely different code path, and the two must agree on every
   line. They agree on 142,403 of 142,403.
3. **Against BaniDB itself** (`--online`) — the same queries run locally and
   against the live API; every verse the API returns must also be found here.

## The keyboard

`KB_ROWS` reproduces SikhiToTheMax's own first-letter layout key for key, so
anyone who has used STTM finds the keys where they expect them, plus a fifth
row for the letters that layout omits — including `E`.

Queries may be typed in either encoding. `toAscii()` folds Unicode Gurmukhi,
independent vowels and ASCII characters to the single indexed form.

## Fonts

Gurbani is set in **Gurbani Akhar Heavy** — the face SikhiToTheMax uses for
it, found in its stylesheet as `.gurbani-font { font-family: gurmukhi_heavy }`
and still the same on its new design. Its two siblings, **Gurbani Akhar** and
**Gurbani Akhar Thick**, are offered too. Copyright Kulbir S. Thind (2001) and
Sarabveer Singh (2016); no licence is stated in the files, which is the
project's call to have made.

### They are not Unicode fonts

The Gurbani Akhar faces contain **no Gurmukhi characters at all**. They are
legacy "ASCII" fonts: the text is Latin letters — `<> siq nwmu` — and the font
draws those letters as ੴ ਸਤਿ ਨਾਮੁ. This is the [second encoding](#two-encodings)
the corpus already keeps, `gurmukhi_ascii`, and it is now published alongside
the Unicode in every shabad file, every bani file, every bani name and the
search index.

`js/script.js` decides, per line, which text to draw:

| Face | What goes on screen |
|---|---|
| a Gurbani Akhar face | `gurmukhi_ascii`, in `.gur.asc` |
| anything else | the Unicode, in `.gur` |

Only scripture is drawn that way. Everything else that is Gurmukhi — the
Punjabi translation, the letters echoed as you search, the on-screen keyboard
— is Unicode, and stays in a Unicode face (Sant Lipi) even while scripture is
in Gurbani Akhar: an ASCII font would turn its punctuation into letters. So
there are two CSS variables, `--gur-ascii-font` for scripture and `--gur-font`
for the rest.

### What the Latin encoding must never do

Leave the screen as if it were the words.

- **Copying** a selection would put `siq nwmu` on the clipboard. A copy
  handler swaps every Gurbani Akhar line in the selection for its Unicode;
  copying three lines gives three lines of real Gurmukhi.
- **Screen readers** would spell out "s i q". The visible ASCII is hidden from
  them, and a visually hidden copy of the Unicode is read instead.
- **Loading** would flash the Latin letters while the font downloads, so these
  faces are `font-display: block`, preloaded, and precached for offline.

### Coverage

Measured against the whole corpus: 2 of 142,405 lines have no ASCII text, and
are drawn in Unicode instead. The fonts draw 102 of the 104 characters the ASCII
text uses; the two they lack — `॥` in two lines and `î` in eleven — fall back to
Sant Lipi, and `î` is an upstream quirk present in the Unicode text too.

### The Unicode faces

**Sant Lipi**, a Unicode face built for Gurbani by the Shabad OS project, was
the default until Gurbani Akhar replaced it. It draws ੴ as one flowing Ik
Onkar where Gurbani Akhar draws ੧ਓ with a detached arc, it is variable (real
weights, not synthesised), and it is what every non-scripture piece of
Gurmukhi is set in. Mukta Mahee, Noto Sans Gurmukhi and the calligraphic
**Tiro Gurmukhi** are also offered. Each face is its own `@font-face` family,
so a browser downloads only the one in use.

Anyone whose saved preference was the old default, Sant Lipi, was moved to
Gurbani Akhar Heavy once (`prefsVersion` 2); anyone who had picked another face
kept it. A saved face that has since been removed falls back to the default.

## Two traps worth knowing

**Nukta letters are Unicode composition exclusions.** `NFC` leaves ਸ਼ as
`ਸ` + `਼` — two codepoints. Per-character lookups silently miss them. The
harness canonicalises the other way, to the single precomposed codepoint, so
one letter is always one character.

**Never split a word between a consonant and its matra.** The vowel sign is
orphaned and the browser renders it on a dotted circle of its own. When the
search screen highlights the first letter of each word, it highlights the
whole *cluster* — the letter together with its marks.
