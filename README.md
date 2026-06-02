# 🥁 Drummer's Cheat Sheet Builder

A fast, keyboard-driven webapp for banging out song structure cheat sheets in
real time — listen to a track and capture its sections, lengths, notes, and
rhythmic hits as fast as you can hear them.

No build step, no dependencies. Open `index.html` in a browser.

## Quick start

```
# just open it
open index.html        # macOS
xdg-open index.html    # Linux

# or serve it
python3 -m http.server 8000   # then visit http://localhost:8000
```

Your work autosaves to the browser (localStorage). Use **Export / Import** to
move sheets between machines, and **Print** for a clean PDF/paper cheat sheet.

## Keyboard shortcuts

The whole point is speed — keep your hands on the keyboard.

| Key | Action |
| --- | --- |
| `i` | Add **Intro** (press again → **Re-Intro**) |
| `v` | Add **Verse** (auto-numbered: Verse 1, Verse 2…) |
| `c` | Add **Chorus** (auto-numbered) |
| `b` | Add **Bridge** (auto-numbered) |
| `o` | Add **Outro** |
| `z` | Add a **custom** section (cursor jumps to the name field) |
| `0`–`9` | Type the section length in measures |
| `n` | Open the **notes** field for the current section |
| `r` | Toggle the **rhythm** notation grid at the end of the section |
| `Tab` | Finish the current section, ready for the next |
| `Shift`+`Tab` | Select the previous section |
| `↑` / `↓` | Select another section |
| `Del` | Delete the selected section |
| `Esc` | Leave a text field, back to shortcut mode |
| `?` | Toggle the shortcut cheat sheet |

### Typical real-time flow

```
v 8 n  (type fills/cues) Esc   →   c 8 r (click the hits)   →   v 1 6 ...
```

`v` makes "Verse 1", `8` sets 8 bars, `n` jots notes, `Esc` returns to shortcut
mode, `c` makes "Chorus 1", `r` opens the rhythm grid…

## Rhythm notation

Press `r` (or the **𝄞 Rhythm** button) to add a rhythm editor to the bottom of a
section. It gives you:

- A drummer-friendly **step grid** (1/8, 1/16, or triplet), grouped by beat with
  bar lines. Click a cell — or focus the grid and use `←` `→` to move and
  `Space` to toggle — to place a hit.
- A live **single-line notation** render below the grid (note heads, stems,
  flags, dots, rests) so the rhythm reads like sheet music.

The grid's meter follows the song's time signature.
