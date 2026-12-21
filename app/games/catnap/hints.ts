import { clashes, nextStep, openCells, type Puzzle, type Step, type Unit } from "./puzzle";

/** What the player has put on a square. */
export const EMPTY = 0;
export const CROSS = 1;
export const CAT = 2;
export type Mark = typeof EMPTY | typeof CROSS | typeof CAT;

export interface Hint {
  text: string;
  /** Squares the explanation talks about. */
  because: number[];
  /** Squares to act on, and what to put there. */
  targets: number[];
  action: Mark;
}

/** Fabric names, in patch order. They match the --cq-fabric-* colors in CSS. */
export const PATCH_NAMES = [
  "rose",
  "sky",
  "butter",
  "sage",
  "lavender",
  "peach",
  "teal",
  "oat",
  "denim",
  "cocoa",
];

export const cellsWith = (board: Mark[], mark: Mark): number[] =>
  board.flatMap((m, i) => (m === mark ? [i] : []));

function unitName({ kind, index }: Unit): string {
  return kind === "patch" ? `the ${PATCH_NAMES[index]} patch` : `${kind} ${index + 1}`;
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** "rows 2 and 3", "the sky and teal patches" */
function unitNames(units: Unit[]): string {
  if (units.length === 1) return unitName(units[0]);
  const { kind } = units[0];
  const words = units.map((u) => (kind === "patch" ? PATCH_NAMES[u.index] : String(u.index + 1)));
  const list = `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
  if (kind === "patch") return `the ${list} patches`;
  return `${kind}s ${list}`;
}

export function explain(step: Step): string {
  switch (step.type) {
    case "place":
      return `${capital(unitName(step.unit))} has only one square left, so its cat sleeps there.`;
    case "confined":
      return `The cat in ${unitName(step.unit)} has to be in ${unitName(step.within)}. Cross off the rest of ${unitName(step.within)}.`;
    case "crowd":
      return step.clear.length === 1
        ? `A cat here would leave no room in ${unitName(step.unit)}, so cross it off.`
        : `A cat on any of these would leave no room in ${unitName(step.unit)}, so cross them off.`;
    case "group":
      return `${capital(unitNames(step.units))} fit only in ${unitNames(step.within)}, so they use those up. Cross off everything else there.`;
  }
}

/**
 * Points out a slip if there is one, otherwise the easiest next deduction.
 * `autoCross` says the board already shows what the found cats rule out; when it
 * doesn't, the player has to draw those X's, so that comes first.
 */
export function getHint(puzzle: Puzzle, board: Mark[], autoCross = true): Hint | null {
  const answer = new Set(puzzle.solution);
  const cats = cellsWith(board, CAT);
  const crosses = cellsWith(board, CROSS);

  const wrongCross = crosses.find((c) => answer.has(c));
  if (wrongCross !== undefined) {
    return {
      text: "This square got crossed off by mistake. A cat could still sleep here.",
      because: [],
      targets: [wrongCross],
      action: EMPTY,
    };
  }
  if (cats.length === puzzle.n) return null;

  if (!autoCross) {
    for (const cat of cats) {
      const targets = board.flatMap((m, i) => (m === EMPTY && clashes(puzzle, cat, i) ? [i] : []));
      if (targets.length) {
        return {
          text: "This cat keeps every other cat out of these squares, so cross them off.",
          because: [cat],
          targets,
          action: CROSS,
        };
      }
    }
  }

  const step = nextStep(puzzle, openCells(puzzle, cats, crosses), cats);
  if (!step) {
    // The solver can't get here from a dealt quilt, but never leave them stuck.
    const cell = puzzle.solution.find((c) => !cats.includes(c))!;
    return { text: "A cat sleeps here.", because: [], targets: [cell], action: CAT };
  }
  if (step.type === "place") {
    return { text: explain(step), because: [], targets: [step.cell], action: CAT };
  }
  return { text: explain(step), because: step.because, targets: step.clear, action: CROSS };
}
