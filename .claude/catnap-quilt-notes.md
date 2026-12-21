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
- One tap toggles an X, a double tap (400 ms) guesses a cat. The cats are fixed
  before the patches are drawn, so a guess is checked against `solution`: right
  finds the cat, wrong costs a heart and leaves a red X. Both are permanent and
  survive Undo and Clear. Dani asked for this. Drag paints X's.
- Sizes go down to 3×3 for Dani's daughter. Three cats can't fit a 3×3 without
  touching, so corners are allowed there only (`mayTouch`). 4×4 has full rules
  but just two cat layouts, so only the patches vary. Both are always easy.
- 1, 2 or 3 hearts, picked on the start screen (default 3). At zero: try the
  same quilt again (can't set a best time) or get a new one.
- Double-tapping a square a found cat already rules out does nothing.
- Automatic crosses are only on easy; Dani wants medium and hard left to the
  player. Hints then point out squares a found cat rules out first.
- They are worked out from the cats, never saved, so they lift when
  a cat is picked up. The switch is in the gear dialog.
- Hints are free, but best times only count without them.
- Each square is its own padded tile with a dark groove round it, because a big
  patch of one color was hard to count across.
- Patches have a print as well as a color, for color-blind players.
- Save key: `catnap-quilt` (settings, best times, game in progress).
