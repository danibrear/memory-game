// ─── Playground Pals: goals and the daily gift ───────────────────────────────
//
// Goals give a young player a "what next?" with a reward at the end. Three are
// shown at a time, in order, so there's always something close to finish.

import { PIECES, type PieceId } from "./config";
import { parkStars, type Park } from "./engine";

export interface Goal {
  id: string;
  text: string;
  target: number;
  reward: number;
  /** Current progress toward the target. */
  measure: (park: Park) => number;
}

const count = (park: Park, ...types: PieceId[]) => park.pieces.filter((p) => types.includes(p.type)).length;
const playKinds = (park: Park) =>
  new Set(park.pieces.filter((p) => PIECES[p.type].kind === "play").map((p) => p.type)).size;
const pathTiles = (park: Park) => park.paths.reduce((a, b) => a + b, 0);

export const GOALS: Goal[] = [
  { id: "jungle1", text: "Build a jungle gym", target: 1, reward: 15, measure: (p) => count(p, "jungle") },
  { id: "kid1", text: "Add your own kid", target: 1, reward: 10, measure: (p) => p.kidsMade },
  { id: "plays25", text: "Kids play 25 times", target: 25, reward: 20, measure: (p) => p.totalPlays },
  { id: "paths10", text: "Draw 10 path tiles", target: 10, reward: 10, measure: pathTiles },
  { id: "unlock1", text: "Unlock something new", target: 1, reward: 20, measure: (p) => p.unlocked.length },
  { id: "sparkle3", text: "Catch 3 sparkles", target: 3, reward: 15, measure: (p) => p.sparklesCollected },
  { id: "scoop5", text: "Make 5 ice creams at the truck", target: 5, reward: 20, measure: (p) => p.icecreamsServed },
  { id: "balloon5", text: "Make 5 balloon bunches", target: 5, reward: 20, measure: (p) => p.balloonsMade },
  { id: "toys1", text: "Help a kid find their lost toys", target: 1, reward: 15, measure: (p) => p.toysFound },
  { id: "puzzle1", text: "Finish a postcard puzzle", target: 1, reward: 20, measure: (p) => p.puzzlesDone },
  { id: "crowd10", text: "Have 10 kids in the park at once", target: 10, reward: 25, measure: (p) => p.bestKids },
  { id: "seesaw2", text: "Build 2 seesaws", target: 2, reward: 20, measure: (p) => count(p, "seesaw") },
  { id: "stars2", text: "Get your park to 2 stars", target: 2, reward: 30, measure: parkStars },
  { id: "upgrade1", text: "Upgrade a piece of equipment", target: 1, reward: 30, measure: (p) => p.upgrades },
  { id: "land1", text: "Buy a new plot of land", target: 1, reward: 40, measure: (p) => p.landBought },
  { id: "plays100", text: "Kids play 100 times", target: 100, reward: 50, measure: (p) => p.totalPlays },
  { id: "green5", text: "Plant 5 flowers, bushes or trees", target: 5, reward: 30, measure: (p) => count(p, "flowers", "bush", "tree") },
  { id: "kid3", text: "Add 3 of your own kids", target: 3, reward: 30, measure: (p) => p.kidsMade },
  { id: "kinds6", text: "Have 6 different kinds of play equipment", target: 6, reward: 40, measure: playKinds },
  { id: "stars3", text: "Get your park to 3 stars", target: 3, reward: 60, measure: parkStars },
  { id: "sparkle15", text: "Catch 15 sparkles", target: 15, reward: 50, measure: (p) => p.sparklesCollected },
  { id: "scoop30", text: "Make 30 ice creams at the truck", target: 30, reward: 80, measure: (p) => p.icecreamsServed },
  { id: "balloon30", text: "Make 30 balloon bunches", target: 30, reward: 80, measure: (p) => p.balloonsMade },
  { id: "toys10", text: "Find lost toys for 10 kids", target: 10, reward: 80, measure: (p) => p.toysFound },
  { id: "puzzle10", text: "Finish 10 postcard puzzles", target: 10, reward: 100, measure: (p) => p.puzzlesDone },
  { id: "crowd20", text: "Have 20 kids in the park at once", target: 20, reward: 60, measure: (p) => p.bestKids },
  { id: "spiral1", text: "Turn a slide into a Spiral Slide", target: 1, reward: 60, measure: (p) => p.pieces.filter((x) => x.type === "slide" && x.level >= 1).length },
  { id: "upgrade5", text: "Upgrade equipment 5 times", target: 5, reward: 100, measure: (p) => p.upgrades },
  { id: "land3", text: "Own 3 new plots of land", target: 3, reward: 100, measure: (p) => p.landBought },
  { id: "plays500", text: "Kids play 500 times", target: 500, reward: 150, measure: (p) => p.totalPlays },
  { id: "unlock10", text: "Unlock 10 things", target: 10, reward: 120, measure: (p) => p.unlocked.length },
  { id: "stars4", text: "Get your park to 4 stars", target: 4, reward: 150, measure: parkStars },
  { id: "crowd35", text: "Have 35 kids in the park at once", target: 35, reward: 200, measure: (p) => p.bestKids },
  { id: "land8", text: "Own 8 new plots of land", target: 8, reward: 300, measure: (p) => p.landBought },
  { id: "maxed1", text: "Fully upgrade something", target: 1, reward: 250, measure: (p) => p.pieces.filter((x) => x.level >= 3).length },
  { id: "multi1", text: "Build a Mega Multi-Slide", target: 1, reward: 400, measure: (p) => p.pieces.filter((x) => x.type === "slide" && x.level >= 3).length },
  { id: "stars5", text: "Get your park to 5 stars", target: 5, reward: 300, measure: parkStars },
  { id: "plays2000", text: "Kids play 2,000 times", target: 2000, reward: 500, measure: (p) => p.totalPlays },
  { id: "landAll", text: "Own the whole map", target: 22, reward: 1000, measure: (p) => p.landBought },
];

export interface GoalStatus {
  goal: Goal;
  progress: number;
  ready: boolean;
}

/** The next few unfinished goals, in order. */
export function activeGoals(park: Park, n = 3): GoalStatus[] {
  return GOALS.filter((g) => !park.goalsDone.includes(g.id))
    .slice(0, n)
    .map((goal) => {
      const progress = Math.min(goal.target, goal.measure(park));
      return { goal, progress, ready: progress >= goal.target };
    });
}

export const readyGoals = (park: Park) => activeGoals(park).filter((g) => g.ready).length;

/** Collect a finished goal's reward. Returns the smiles given (0 if not ready). */
export function claimGoal(park: Park, id: string): number {
  const g = activeGoals(park).find((x) => x.goal.id === id);
  if (!g || !g.ready) return 0;
  park.goalsDone.push(id);
  park.smiles += g.goal.reward;
  park.totalSmiles += g.goal.reward;
  return g.goal.reward;
}

// ─── Daily gift ───────────────────────────────────────────────────────────────

/** Local calendar date as YYYY-MM-DD. */
export function dayKey(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export const giftReady = (park: Park, now: Date) => park.lastGift !== dayKey(now);

/** What today's gift would be worth: grows with a daily streak (up to a week) and stars. */
export function giftValue(park: Park, now: Date) {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const streak = park.lastGift === dayKey(yesterday) ? park.giftStreak + 1 : 1;
  return { streak, smiles: 15 + 5 * Math.min(streak, 7) + 5 * parkStars(park) };
}

export function claimGift(park: Park, now: Date): number {
  if (!giftReady(park, now)) return 0;
  const { streak, smiles } = giftValue(park, now);
  park.lastGift = dayKey(now);
  park.giftStreak = streak;
  park.smiles += smiles;
  park.totalSmiles += smiles;
  return smiles;
}
