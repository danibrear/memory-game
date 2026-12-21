# Catnap Quilt notes

Cat logic puzzle at `/catnap`: one cat per row, column and patch, none touching
(corners count). Built Dec 2026 as an ad-free, original take on the genre, with
its own name, quilt theme and SVG cats.

- `app/games/catnap/puzzle.ts`: rules, brute-force answer counter, human-style
  solver (`nextStep`), generator (`dealQuilt`). No DOM.
- `hints.ts`: turns the solver's next step into a sentence plus squares to
  highlight. Checks for a misplaced cat or cross first.
- `dealer.ts` + `worker.ts`: deal in a Web Worker and sew the next quilt early.
- `Cat.tsx`, `audio.ts`, `app/styles/catnap.css` (`cq-*`), `app/routes/catnap.tsx`.

## How a quilt is made
1. Pick random cats that obey the rules, then grow a patch from each.
2. While another answer exists, give one of its squares to a neighbouring patch.
3. Tailor: move edge squares until the patch sizes, clear start (a patch of 3 or
   fewer squares in one line) and difficulty are right. The solver must finish
   without guessing, which also proves the answer is the only one.

Difficulty is the hardest step needed. Easy: last square, or a patch boxed into
one line. Medium: "a cat here would leave no room there". Hard: groups of
patches sharing the same rows or columns.

## Choices
- A "No cat / Cat" switch decides what a tap does (Dani found tap-to-cycle
  confusing). Drag paints X's in No cat mode; right-click does the other mark.
- Automatic crosses are worked out from the cats, never saved, so they lift when
  a cat is picked up. The switch is in the gear dialog.
- No lives or penalties. Best times only count without hints.
- Patches have a print as well as a color, for color-blind players.
- Save key: `catnap-quilt` (settings, best times, game in progress).
