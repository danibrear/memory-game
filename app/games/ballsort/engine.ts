/**
 * Ball Sort's rules, dealing and solving. No React and no storage in here.
 */

/** Color indices from the bottom of the tube to the top. */
export type Tube = number[];

type Random = () => number;

export function isSolved(tubes: Tube[], tubeCapacity: number): boolean {
  return tubes.every(
    (tube) =>
      tube.length === 0 ||
      (tube.length === tubeCapacity && tube.every((b) => b === tube[0])),
  );
}

export function getTopGroup(tube: Tube): { color: number; count: number } {
  if (tube.length === 0) return { color: -1, count: 0 };
  const topColor = tube[tube.length - 1];
  let count = 0;
  for (let i = tube.length - 1; i >= 0; i--) {
    if (tube[i] === topColor) count++;
    else break;
  }
  return { color: topColor, count };
}

export function getMovableCount(
  source: Tube,
  dest: Tube,
  tubeCapacity: number,
): number {
  const { count } = getTopGroup(source);
  if (count === 0) return 0;
  const destSpace = tubeCapacity - dest.length;
  if (destSpace === 0) return 0;
  return Math.min(count, destSpace);
}

/** The same tubes in another order are the same position. */
function positionKey(tubes: Tube[]): string {
  return tubes
    .map((t) => t.join(","))
    .sort()
    .join("|");
}

/** Every position one sensible pour away. */
function poursFrom(tubes: Tube[], tubeCapacity: number): Tube[][] {
  const next: Tube[][] = [];
  for (let src = 0; src < tubes.length; src++) {
    const { color, count } = getTopGroup(tubes[src]);
    // Nothing to pour, or a finished tube.
    if (count === 0 || count === tubeCapacity) continue;

    let triedEmpty = false;
    for (let dst = 0; dst < tubes.length; dst++) {
      if (src === dst) continue;
      const dest = tubes[dst];
      if (dest.length === 0) {
        // Moving a whole tube to an empty one changes nothing, and all empty tubes are alike.
        if (triedEmpty || count === tubes[src].length) continue;
        triedEmpty = true;
      } else if (dest[dest.length - 1] !== color) continue;

      const movable = getMovableCount(tubes[src], dest, tubeCapacity);
      if (movable === 0) continue;
      const after = tubes.map((t) => [...t]);
      after[dst].push(...after[src].splice(after[src].length - movable, movable));
      next.push(after);
    }
  }
  return next;
}

/** How many positions `canWin` looks at before it gives up. */
const MAX_WIN_CHECK = 20_000;

/**
 * Whether the puzzle can be finished at all. Goes deep first, so it answers in a few
 * milliseconds where finding the shortest solution can take hundreds. A puzzle too
 * tangled to decide counts as no.
 */
export function canWin(initialTubes: Tube[], tubeCapacity: number): boolean {
  const visited = new Set([positionKey(initialTubes)]);
  const stack = [initialTubes];
  while (stack.length > 0 && visited.size < MAX_WIN_CHECK) {
    const tubes = stack.pop()!;
    if (isSolved(tubes, tubeCapacity)) return true;
    for (const next of poursFrom(tubes, tubeCapacity)) {
      const key = positionKey(next);
      if (visited.has(key)) continue;
      visited.add(key);
      stack.push(next);
    }
  }
  return false;
}

/** Fair shuffles to try before mixing up a solved board instead. */
const DEAL_TRIES = 40;

/**
 * Deals a puzzle that can always be won.
 *
 * With two or more empty tubes nearly every shuffle can be, so the first one is usually
 * kept. With a single empty tube and many colors almost none can, so rather than
 * shuffling for seconds, this starts from the solved board and swaps balls at random,
 * taking back any swap that would make the puzzle impossible.
 */
export function generatePuzzle(
  numColors: number,
  extraTubes: number,
  tubeCapacity: number,
  random: Random = Math.random,
): Tube[] {
  const sorted: number[] = [];
  for (let c = 0; c < numColors; c++) {
    for (let i = 0; i < tubeCapacity; i++) sorted.push(c);
  }
  const pick = (n: number) => Math.floor(random() * n);
  const toTubes = (balls: number[]): Tube[] => [
    ...Array.from({ length: numColors }, (_, t) =>
      balls.slice(t * tubeCapacity, (t + 1) * tubeCapacity),
    ),
    ...Array.from({ length: extraTubes }, () => []),
  ];

  for (let attempt = 0; attempt < DEAL_TRIES; attempt++) {
    const balls = [...sorted];
    for (let i = balls.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [balls[i], balls[j]] = [balls[j], balls[i]];
    }
    const tubes = toTubes(balls);
    if (!isSolved(tubes, tubeCapacity) && canWin(tubes, tubeCapacity)) return tubes;
  }

  const balls = [...sorted];
  for (let swaps = balls.length * 4; swaps > 0; swaps--) {
    const i = pick(balls.length);
    const j = pick(balls.length);
    if (balls[i] === balls[j]) continue;
    [balls[i], balls[j]] = [balls[j], balls[i]];
    const tubes = toTubes(balls);
    if (isSolved(tubes, tubeCapacity) || !canWin(tubes, tubeCapacity)) {
      [balls[i], balls[j]] = [balls[j], balls[i]];
    }
  }
  return toTubes(balls);
}

const MAX_VISITED = 50_000;

/** The fewest moves to finish, or null if that takes too long to work out. */
export function solvePuzzle(initialTubes: Tube[], tubeCapacity: number): number | null {
  if (isSolved(initialTubes, tubeCapacity)) return 0;

  const visited = new Set([positionKey(initialTubes)]);
  let current = [initialTubes];
  let moves = 0;

  while (current.length > 0 && visited.size < MAX_VISITED) {
    moves++;
    const next: Tube[][] = [];
    for (const tubes of current) {
      for (const after of poursFrom(tubes, tubeCapacity)) {
        if (isSolved(after, tubeCapacity)) return moves;
        const key = positionKey(after);
        if (visited.has(key)) continue;
        visited.add(key);
        next.push(after);
      }
    }
    current = next;
  }

  return null;
}
