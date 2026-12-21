import {
  faArrowLeft,
  faBed,
  faCat,
  faCheck,
  faClock,
  faCrown,
  faEraser,
  faGear,
  faHeart,
  faHeartCrack,
  faLightbulb,
  faPlay,
  faRepeat,
  faRotateLeft,
  faShuffle,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { FormControlLabel, Switch } from "@mui/material";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  ChoiceGroup,
  Confetti,
  GameShell,
  getGame,
  KitButton,
  KitDialog,
  Panel,
  StartScreen,
  StatPill,
  Stepper,
  useDealIn,
  type Choice,
} from "~/components/game/GameKit";
import { setMuted, sfx, unlockAudio } from "~/games/catnap/audio";
import Cat from "~/games/catnap/Cat";
import { deal, warm } from "~/games/catnap/dealer";
import {
  CAT,
  cellsWith,
  CROSS,
  EMPTY,
  getHint,
  PATCH_NAMES,
  type Hint,
  type Mark,
} from "~/games/catnap/hints";
import {
  clashes,
  isSolved,
  MAX_SIZE,
  mayTouch,
  MIN_SIZE,
  MIN_SIZE_FOR_LEVELS,
  type Difficulty,
  type Puzzle,
} from "~/games/catnap/puzzle";
import { getStoredData, setStoredData } from "~/storage";
import catnapStyles from "~/styles/catnap.css?url";
import type { Route } from "./+types/catnap";

export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: catnapStyles }];

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Catnap Quilt - Games by DaniB" },
    {
      name: "description",
      content:
        "A cozy logic puzzle with no ads: tuck one cat into every row, column and patch of the quilt.",
    },
  ];
}

const STORAGE_KEY = "catnap-quilt";

/** Two taps on a square within this long make a double tap. */
const DOUBLE_TAP_MS = 400;

type Phase = "START" | "DEALING" | "PLAYING" | "WON" | "LOST";

interface GameInProgress {
  puzzle: Puzzle;
  board: Mark[];
  secs: number;
  hints: number;
  /** Hearts this quilt started with. */
  hearts: number;
  /** Squares guessed wrongly. Each one cost a heart and stays crossed off. */
  misses: number[];
  /** Started over after running out of hearts, so it can't set a best time. */
  retried: boolean;
}

interface Saved {
  size: number;
  difficulty: Difficulty;
  /** Wrong guesses allowed per quilt. */
  hearts: number;
  /** On easy, show crosses on every square a found cat rules out. */
  autoCross: boolean;
  muted: boolean;
  solved: number;
  /** Fastest time in seconds without hints, by "size-difficulty". */
  best: Record<string, number>;
  game: GameInProgress | null;
}

const DEFAULT_SAVE: Saved = {
  size: 6,
  difficulty: "easy",
  hearts: 3,
  autoCross: true,
  muted: false,
  solved: 0,
  best: {},
  game: null,
};

const DIFFICULTIES: Choice<Difficulty>[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];
const DIFFICULTY_NOTES: Record<Difficulty, string> = {
  easy: "One patch at a time",
  medium: "Look for squares that crowd a patch out",
  hard: "Juggle several patches at once",
};

const HEARTS: Choice<number>[] = [1, 2, 3].map((n) => ({
  value: n,
  label: String(n),
  icon: faHeart,
  title: n === 1 ? "One wrong guess ends it" : `${n} wrong guesses end it`,
}));

const freshGame = (puzzle: Puzzle, hearts: number, retried = false): GameInProgress => ({
  puzzle,
  board: new Array<Mark>(puzzle.n * puzzle.n).fill(EMPTY),
  secs: 0,
  hints: 0,
  hearts,
  misses: [],
  retried,
});

const bestKey = (n: number, d: Difficulty) => `${n}-${d}`;
const clock = (secs: number) =>
  `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}`;

function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/**
 * A damaged save is ignored, not trusted. Quilts saved before hearts existed
 * may hold cats in the wrong place, so those are taken off.
 */
function readGame(game: Partial<GameInProgress> | null | undefined): GameInProgress | null {
  const puzzle = game?.puzzle;
  const n = puzzle?.n;
  if (!game || !puzzle || !n || puzzle.solution?.length !== n) return null;
  if (game.board?.length !== n * n || puzzle.regions?.length !== n * n) return null;
  return {
    ...freshGame(puzzle, DEFAULT_SAVE.hearts),
    ...game,
    board: game.board.map((m, i) => (m === CAT && !puzzle.solution.includes(i) ? EMPTY : m)),
  };
}

/** SVG path along every edge where two patches meet, in cell units. */
function seamPath({ n, regions }: Puzzle): string {
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cell = r * n + c;
      if (c < n - 1 && regions[cell] !== regions[cell + 1]) d += `M${c + 1} ${r}v1`;
      if (r < n - 1 && regions[cell] !== regions[cell + n]) d += `M${c} ${r + 1}h1`;
    }
  }
  return d;
}

const howTo = (n: number) => [
  "One cat is hiding in every row, every column and every color patch.",
  mayTouch(n)
    ? "This quilt is so small that cats can snuggle up at the corners."
    : "Cats like their space: no two can touch, not even at the corners.",
  "Tap to X out a square. Double-tap when you're sure a cat is there.",
  "A wrong guess costs a heart.",
];

function Rules({ n }: { n: number }) {
  return (
    <ul className="cq-rules">
      {howTo(n).map((rule) => (
        <li key={rule}>{rule}</li>
      ))}
    </ul>
  );
}

export default function CatnapQuilt() {
  const game = getGame("catnap");

  const [phase, setPhase] = useState<Phase>("START");
  const [save, setSave] = useState<Saved>(DEFAULT_SAVE);
  const [loaded, setLoaded] = useState(false);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [board, setBoard] = useState<Mark[]>([]);
  const [history, setHistory] = useState<Mark[][]>([]);
  const [secs, setSecs] = useState(0);
  const [hints, setHints] = useState(0);
  const [hint, setHint] = useState<Hint | null>(null);
  const [hearts, setHearts] = useState(DEFAULT_SAVE.hearts);
  const [misses, setMisses] = useState<number[]>([]);
  const [retried, setRetried] = useState(false);
  /** The square just guessed wrongly, while its cat-who-isn't glares. */
  const [oops, setOops] = useState<number | null>(null);
  const [newBest, setNewBest] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [focusCell, setFocusCell] = useState(0);
  const [dealId, setDealId] = useState(0);

  const { size } = save;
  const hasLevels = size >= MIN_SIZE_FOR_LEVELS;
  const difficulty = hasLevels ? save.difficulty : "easy";
  /** Medium and hard leave every X to the player. */
  const autoCross = save.autoCross && puzzle?.difficulty === "easy";
  const update = (patch: Partial<Saved>) => setSave((s) => ({ ...s, ...patch }));

  const boardRef = useRef<HTMLDivElement>(null);
  useDealIn(boardRef, dealId, { selector: ".cq-cell", cols: puzzle?.n, maxTotal: 420 });

  // ── Saved progress ──
  useEffect(() => {
    const stored = getStoredData(STORAGE_KEY) as Partial<Saved> | null;
    if (stored) {
      const merged = { ...DEFAULT_SAVE, ...stored, game: readGame(stored.game) };
      setSave(merged);
      setMuted(merged.muted);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) setStoredData(STORAGE_KEY, save);
  }, [loaded, save]);

  useEffect(() => {
    if (phase === "PLAYING" && puzzle) {
      update({ game: { puzzle, board, secs, hints, hearts, misses, retried } });
    }
  }, [phase, puzzle, board, secs, hints, hearts, misses, retried]);

  useEffect(() => {
    if (oops === null) return;
    const t = window.setTimeout(() => setOops(null), 1100);
    return () => clearTimeout(t);
  }, [oops]);

  // Start sewing the likely next quilt while the player is busy.
  useEffect(() => {
    if (loaded && phase !== "DEALING") warm({ n: size, difficulty });
  }, [loaded, phase, size, difficulty]);

  // ── Clock: stops while the tab is hidden or a dialog is open ──
  useEffect(() => {
    if (phase !== "PLAYING" || settingsOpen || confirmNew) return;
    const t = window.setInterval(() => {
      if (!document.hidden) setSecs((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [phase, settingsOpen, confirmNew]);

  // ── Dealing ──
  const show = (g: GameInProgress) => {
    setPuzzle(g.puzzle);
    setBoard(g.board);
    setSecs(g.secs);
    setHints(g.hints);
    setHearts(g.hearts);
    setMisses(g.misses);
    setRetried(g.retried);
    setOops(null);
    setHistory([]);
    setHint(null);
    setNewBest(false);
    setFocusCell(0);
    setDealId((d) => d + 1);
    setPhase("PLAYING");
  };

  /** Only the latest deal counts, in case the player backs out of a slow one. */
  const dealToken = useRef(0);
  const newQuilt = async () => {
    unlockAudio();
    setConfirmNew(false);
    const token = ++dealToken.current;
    setPhase("DEALING");
    const next = await deal({ n: size, difficulty });
    if (token !== dealToken.current) return;
    show(freshGame(next, save.hearts));
  };

  const goHome = () => {
    dealToken.current++;
    setPhase("START");
  };

  // ── What's on the board ──
  const cats = useMemo(() => cellsWith(board, CAT), [board]);
  const heartsLeft = hearts - misses.length;
  /** Squares crossed off for the player. Worked out fresh, so they lift with the cat. */
  const ruledOut = useMemo(() => {
    const out = new Set<number>();
    if (!puzzle || !autoCross) return out;
    for (const cat of cats) {
      for (let i = 0; i < board.length; i++) if (clashes(puzzle, cat, i)) out.add(i);
    }
    return out;
  }, [puzzle, autoCross, cats, board.length]);
  const looksCrossed = (cell: number) =>
    board[cell] === CROSS || (board[cell] === EMPTY && ruledOut.has(cell));
  const seams = useMemo(() => (puzzle ? seamPath(puzzle) : ""), [puzzle]);

  // ── Moves ──
  const commit = (next: Mark[]) => {
    setHistory((h) => [...h.slice(-199), board]);
    setBoard(next);
    setHint(null);
  };

  const finishIfSolved = (next: Mark[]) => {
    if (!puzzle || !isSolved(puzzle, cellsWith(next, CAT))) return false;
    const key = bestKey(puzzle.n, puzzle.difficulty);
    const record =
      hints === 0 && !retried && (!(key in save.best) || secs < save.best[key]);
    setNewBest(record);
    update({
      solved: save.solved + 1,
      best: record ? { ...save.best, [key]: secs } : save.best,
      game: null,
    });
    setPhase("WON");
    sfx.win();
    return true;
  };

  /** Found cats and wrong guesses are facts now, so they can't be changed. */
  const isSettled = (cell: number) => board[cell] === CAT || misses.includes(cell);

  const setCell = (cell: number, mark: typeof EMPTY | typeof CROSS) => {
    if (phase !== "PLAYING" || !puzzle || isSettled(cell) || board[cell] === mark) return;
    const next = [...board];
    next[cell] = mark;
    commit(next);
    if (mark === CROSS) sfx.stitch();
    else sfx.unpick();
  };

  /**
   * Says "there's a cat here". The answer was fixed before the quilt was cut, so
   * the guess is right or it costs a heart. Guesses can't be undone; `before`
   * is the board from ahead of the double tap, without the X its first tap made.
   */
  const guess = (cell: number, before: Mark[] = board) => {
    // Squares ruled out by a found cat can't cost a heart by accident.
    if (phase !== "PLAYING" || !puzzle || isSettled(cell) || ruledOut.has(cell)) return;
    const right = puzzle.solution.includes(cell);
    const next = [...before];
    next[cell] = right ? CAT : CROSS;
    setHistory((h) => {
      const at = h.lastIndexOf(before);
      return at < 0 ? h : h.slice(0, at);
    });
    setBoard(next);
    setHint(null);
    if (right) {
      if (!finishIfSolved(next)) sfx.mew();
      return;
    }
    setMisses([...misses, cell]);
    setOops(cell);
    if (heartsLeft > 1) {
      sfx.grumpy();
      return;
    }
    // Out of hearts: keep the same quilt ready for another go.
    update({ game: freshGame(puzzle, hearts, true) });
    setPhase("LOST");
    sfx.lose();
  };

  const lastTap = useRef<{ cell: number; time: number; before: Mark[] } | null>(null);

  /**
   * One tap toggles an X; a double tap guesses a cat. The X appears right away
   * rather than waiting to see if a second tap comes.
   */
  const tap = (cell: number) => {
    unlockAudio();
    if (isSettled(cell) || (ruledOut.has(cell) && board[cell] === EMPTY)) return;
    const first = lastTap.current;
    const now = performance.now();
    if (first && first.cell === cell && now - first.time < DOUBLE_TAP_MS) {
      lastTap.current = null;
      guess(cell, first.before);
      return;
    }
    lastTap.current = { cell, time: now, before: board };
    setCell(cell, board[cell] === CROSS ? EMPTY : CROSS);
  };

  /** The last board that differs from now once found cats and misses are kept. */
  const undoTo = useMemo(() => {
    for (let at = history.length - 1; at >= 0; at--) {
      const to = history[at].map((m, i) =>
        board[i] === CAT ? CAT : misses.includes(i) ? CROSS : m,
      );
      if (to.some((m, i) => m !== board[i])) return { at, to };
    }
    return null;
  }, [history, board, misses]);

  const undo = useCallback(() => {
    if (phase !== "PLAYING" || !undoTo) return;
    setBoard(undoTo.to);
    setHistory(history.slice(0, undoTo.at));
    setHint(null);
    sfx.unpick();
  }, [phase, history, undoTo]);

  /** Lifts every X the player drew. Found cats and wrong guesses stay. */
  const wiped = board.map((m, i) => (isSettled(i) ? m : EMPTY));

  const askHint = () => {
    if (!puzzle) return;
    unlockAudio();
    const next = getHint(puzzle, board, autoCross);
    if (!next) return;
    if (!hint) setHints((h) => h + 1);
    setHint(next);
    sfx.hint();
  };

  const applyHint = () => {
    if (!hint) return;
    if (hint.action === CAT) {
      guess(hint.targets[0]);
      return;
    }
    const next = [...board];
    for (const cell of hint.targets) next[cell] = hint.action;
    commit(next);
    sfx.stitch();
  };

  // ── Pointer: tap a square, or drag to cross off (or clear) a run of them ──
  const drag = useRef<{
    id: number;
    start: number;
    last: number;
    paint: Mark | null;
    before: Mark[];
    now: Mark[];
  } | null>(null);

  /** When a finger or mouse last touched the board, to ignore the click it causes. */
  const lastPointer = useRef(-Infinity);

  const cellAt = (e: PointerEvent): number | null => {
    const el = boardRef.current;
    if (!el || !puzzle) return null;
    const box = el.getBoundingClientRect();
    const col = Math.floor(((e.clientX - box.left) / box.width) * puzzle.n);
    const row = Math.floor(((e.clientY - box.top) / box.height) * puzzle.n);
    if (col < 0 || row < 0 || col >= puzzle.n || row >= puzzle.n) return null;
    return row * puzzle.n + col;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (phase !== "PLAYING" || drag.current || (e.pointerType === "mouse" && e.button > 0)) return;
    const cell = cellAt(e);
    if (cell === null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPointer.current = e.timeStamp;
    drag.current = {
      id: e.pointerId,
      start: cell,
      last: cell,
      paint:
        board[cell] === CAT
          ? null
          : board[cell] === CROSS && !misses.includes(cell)
            ? EMPTY
            : CROSS,
      before: board,
      now: board,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !puzzle) return;
    const cell = cellAt(e);
    if (cell === null || cell === d.last) return;
    const from = d.last;
    d.last = cell;
    if (d.paint === null) return;
    // Fill in squares a fast swipe jumped over.
    const n = puzzle.n;
    const dr = Math.floor(cell / n) - Math.floor(from / n);
    const dc = (cell % n) - (from % n);
    const steps = Math.max(Math.abs(dr), Math.abs(dc));
    const next = [...d.now];
    for (let i = 0; i <= steps; i++) {
      const r = Math.floor(from / n) + Math.round((dr * i) / steps);
      const c = (from % n) + Math.round((dc * i) / steps);
      const at = r * n + c;
      if (isSettled(at) || (d.paint === CROSS && ruledOut.has(at))) continue;
      next[at] = d.paint;
    }
    if (next.some((m, i) => m !== d.now[i])) {
      d.now = next;
      setBoard(next);
      setHint(null);
      if (d.paint === CROSS) sfx.stitch();
      else sfx.unpick();
    }
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    lastPointer.current = e.timeStamp;
    unlockAudio();
    if (d.now !== d.before) setHistory((h) => [...h.slice(-199), d.before]);
    else if (e.type === "pointerup" && d.last === d.start) {
      setFocusCell(d.start);
      tap(d.start);
    }
  };

  // ── Keyboard ──
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!puzzle || e.metaKey || e.ctrlKey || e.altKey) return;
    const n = puzzle.n;
    const row = Math.floor(focusCell / n);
    const col = focusCell % n;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const move = moves[e.key];
    const key = e.key.toLowerCase();
    if (move) {
      const r = Math.min(n - 1, Math.max(0, row + move[0]));
      const c = Math.min(n - 1, Math.max(0, col + move[1]));
      const next = r * n + c;
      setFocusCell(next);
      boardRef.current?.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus();
    } else if (key === "x") setCell(focusCell, board[focusCell] === CROSS ? EMPTY : CROSS);
    else if (key === "c") guess(focusCell);
    else if (key === "backspace" || key === "delete") setCell(focusCell, EMPTY);
    else return;
    e.preventDefault();
  };

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo]);

  // ── Start ──
  if (phase === "START") {
    const best = save.best[bestKey(size, difficulty)];
    const waiting = save.game;
    return (
      <GameShell game={game}>
        <StartScreen
          game={game}
          subtitle="Work out where every cat is napping. It's all logic, so you never have to guess.">
          {waiting && (
            <KitButton
              size="lg"
              icon={faBed}
              onClick={() => {
                unlockAudio();
                show(waiting);
              }}>
              Keep going
            </KitButton>
          )}
          <Panel label="Quilt size">
            <Stepper
              label="quilt size"
              value={size}
              min={MIN_SIZE}
              max={MAX_SIZE}
              onChange={(n) => update({ size: n })}>
              {size}×{size}
              <span className="dg-label">{size} cats</span>
            </Stepper>
            {hasLevels ? (
              <>
                <ChoiceGroup
                  label="Difficulty"
                  options={DIFFICULTIES}
                  value={difficulty}
                  onChange={(d) => update({ difficulty: d })}
                />
                <span className="dg-caption">{DIFFICULTY_NOTES[difficulty]}</span>
              </>
            ) : (
              <span className="dg-caption">
                {mayTouch(size)
                  ? "A tiny one for beginners. Cats can touch at the corners."
                  : "A small one for beginners"}
              </span>
            )}
            <ChoiceGroup
              label="Hearts"
              options={HEARTS}
              value={save.hearts}
              onChange={(h) => update({ hearts: h })}
            />
            <span className="dg-caption">
              {save.hearts === 1
                ? "One wrong guess and it's over"
                : `${save.hearts} wrong guesses and it's over`}
            </span>
            <KitButton
              size={waiting ? "md" : "lg"}
              variant={waiting ? "neutral" : "primary"}
              icon={faPlay}
              onClick={newQuilt}>
              {waiting ? "New quilt" : "Play!"}
            </KitButton>
          </Panel>
          {(best !== undefined || save.solved > 0) && (
            <div className="dg-row">
              {best !== undefined && (
                <StatPill icon={faCrown} color="#f59e0b" bump={false}>
                  Best {clock(best)}
                </StatPill>
              )}
              <StatPill icon={faCheck} color="#16a34a">
                {save.solved} finished
              </StatPill>
            </div>
          )}
          <Panel label="How to play">
            <Rules n={size} />
          </Panel>
        </StartScreen>
      </GameShell>
    );
  }

  // ── Dealing ──
  if (phase === "DEALING" || !puzzle) {
    return (
      <GameShell game={game}>
        <div className="cq-sewing" role="status">
          <div className="cq-sewing-cat">
            <Cat coat={0} />
          </div>
          <p className="dg-subtitle">Sewing a new quilt…</p>
          <KitButton size="sm" variant="neutral" icon={faArrowLeft} onClick={goHome}>
            Back
          </KitButton>
        </div>
      </GameShell>
    );
  }

  // ── Playing and won ──
  const n = puzzle.n;
  const won = phase === "WON";
  const lost = phase === "LOST";
  const because = new Set(hint?.because);
  const targets = new Set(hint?.targets);
  const markName = (cell: number) =>
    board[cell] === CAT
      ? "cat"
      : misses.includes(cell)
        ? "no cat, wrong guess"
        : looksCrossed(cell)
        ? "no cat"
        : "empty";

  return (
    <GameShell game={game}>
      {won && <Confetti />}
      <div className="cq-play" style={{ "--n": n } as CSSProperties}>
        <div className="cq-hud">
          <KitButton
            round
            size="sm"
            variant="neutral"
            icon={faArrowLeft}
            aria-label="Back to menu"
            onClick={goHome}
          />
          <div className="cq-stats">
            <StatPill icon={faCat} label={`${cats.length} of ${n} cats found`}>
              {cats.length}/{n}
            </StatPill>
            <StatPill icon={faClock} bump={false} label="Time">
              <span className="dg-count">{clock(secs)}</span>
            </StatPill>
            <span
              className="dg-pill cq-hearts"
              role="img"
              aria-label={`${heartsLeft} of ${hearts} hearts left`}>
              {Array.from({ length: hearts }, (_, i) => (
                <FontAwesomeIcon
                  key={i}
                  icon={faHeart}
                  className={cx("cq-heart", i >= heartsLeft && "is-spent")}
                />
              ))}
            </span>
          </div>
          <div className="cq-hud-end">
            <KitButton
              round
              size="sm"
              variant="neutral"
              icon={faGear}
              aria-label="Rules and settings"
              onClick={() => setSettingsOpen(true)}
            />
          </div>
        </div>

        <div className={cx("cq-quilt", won && "is-won", lost && "is-lost", hint && "has-hint")}>
          <div
            ref={boardRef}
            className="cq-board"
            role="grid"
            aria-label={`Quilt, ${n} by ${n}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onContextMenu={(e) => {
              // A long press or right-click shouldn't open a menu mid-puzzle.
              e.preventDefault();
            }}
            onKeyDown={onKeyDown}>
            {Array.from({ length: n }, (_, r) => (
              <div key={r} role="row" className="cq-row">
                {puzzle.regions.slice(r * n, r * n + n).map((patch, c) => {
                  const cell = r * n + c;
                  return (
                    <button
                      key={cell}
                      type="button"
                      role="gridcell"
                      data-cell={cell}
                      tabIndex={cell === focusCell ? 0 : -1}
                      aria-label={`Row ${r + 1}, column ${c + 1}, ${PATCH_NAMES[patch]} patch, ${markName(cell)}`}
                      className={cx(
                        "cq-cell",
                        `cq-fabric-${patch}`,
                        because.has(cell) && "is-because",
                        targets.has(cell) && "is-target",
                      )}
                      style={{ "--wave": `${(r + c) * 45}ms` } as CSSProperties}
                      onFocus={() => setFocusCell(cell)}
                      // The board handles pointers; this is for Enter, Space and
                      // screen readers. Some browsers also send a click after a
                      // touch, which must not count as a second tap.
                      onClick={(e) => {
                        if (e.detail === 0 && e.timeStamp - lastPointer.current > 700) tap(cell);
                      }}>
                      {board[cell] === CAT ? (
                        <span className="cq-sleeper">
                          <Cat coat={patch} />
                        </span>
                      ) : oops === cell ? (
                        <span className="cq-sleeper is-grumpy">
                          <Cat coat={patch} awake />
                        </span>
                      ) : (
                        looksCrossed(cell) && (
                          <span
                            className={cx(
                              "cq-cross",
                              board[cell] === EMPTY && "is-auto",
                              misses.includes(cell) && "is-miss",
                            )}
                          />
                        )
                      )}
                      {targets.has(cell) && hint?.action === CROSS && (
                        <span className="cq-cross is-ghost" />
                      )}
                      {targets.has(cell) && hint?.action === CAT && (
                        <span className="cq-sleeper is-ghost">
                          <Cat coat={patch} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <svg className="cq-seams" viewBox={`0 0 ${n} ${n}`} aria-hidden>
            <path className="cq-seam" d={seams} />
            <path className="cq-thread" d={seams} />
          </svg>
        </div>

        {won ? (
          <div className="cq-note cq-note--won" role="status">
            <h1 className="cq-won-title">Everyone's asleep!</h1>
            <p>
              {clock(secs)} with {heartsLeft} of {hearts} {hearts === 1 ? "heart" : "hearts"} left
              {hints > 0 && ` and ${hints} ${hints === 1 ? "hint" : "hints"}`}
              {newBest && " · your best yet"}
            </p>
            <div className="dg-row">
              <KitButton variant="neutral" icon={faGear} onClick={goHome}>
                Change size
              </KitButton>
              <KitButton icon={faPlay} onClick={newQuilt}>
                Next quilt
              </KitButton>
            </div>
          </div>
        ) : lost ? (
          <div className="cq-note cq-note--won" role="status">
            <h1 className="cq-won-title">
              <FontAwesomeIcon icon={faHeartCrack} className="cq-broken" /> Out of hearts
            </h1>
            <p>The cats are in the same spots if you want another go.</p>
            <div className="dg-row">
              <KitButton variant="neutral" icon={faShuffle} onClick={newQuilt}>
                New quilt
              </KitButton>
              <KitButton icon={faRepeat} onClick={() => show(freshGame(puzzle, hearts, true))}>
                Try again
              </KitButton>
            </div>
          </div>
        ) : (
          <>
            <div className={cx("cq-note", hint && "is-hint")} role="status">
              {hint ? (
                <>
                  <p>{hint.text}</p>
                  <div className="cq-note-actions">
                    <KitButton size="sm" variant="neutral" onClick={() => setHint(null)}>
                      Got it
                    </KitButton>
                    <KitButton size="sm" onClick={applyHint}>
                      Do it for me
                    </KitButton>
                  </div>
                </>
              ) : (
                <p className={oops === null ? "cq-tip" : undefined}>
                  {oops === null
                    ? "Tap for an X, double-tap where a cat is. Drag to X out a few."
                    : `No cat there! ${heartsLeft} ${heartsLeft === 1 ? "heart" : "hearts"} left.`}
                </p>
              )}
            </div>
            <div className="cq-tools">
              <KitButton
                size="sm"
                variant="neutral"
                icon={faRotateLeft}
                disabled={!undoTo}
                onClick={undo}>
                Undo
              </KitButton>
              <KitButton
                size="sm"
                variant="neutral"
                icon={faEraser}
                disabled={wiped.every((m, i) => m === board[i])}
                onClick={() => {
                  commit(wiped);
                  sfx.unpick();
                }}>
                Clear
              </KitButton>
              <KitButton
                size="sm"
                variant="neutral"
                icon={faShuffle}
                onClick={() => (cats.length ? setConfirmNew(true) : void newQuilt())}>
                New
              </KitButton>
              <KitButton size="sm" icon={faLightbulb} disabled={!!hint} onClick={askHint}>
                Hint
              </KitButton>
            </div>
          </>
        )}
      </div>

      <KitDialog
        game={game}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        icon={faCat}
        title="How to play">
        <Rules n={n} />
        <p className="cq-keys">
          On a keyboard: arrows to move, X to cross off, C to
          guess a cat.
        </p>
        {puzzle.difficulty === "easy" && (
          <FormControlLabel
            className="cq-switch"
            control={
              <Switch checked={save.autoCross} onChange={(e) => update({ autoCross: e.target.checked })} />
            }
            label="Cross off squares for me when I find a cat"
          />
        )}
        <FormControlLabel
          className="cq-switch"
          control={
            <Switch
              checked={!save.muted}
              onChange={(e) => {
                setMuted(!e.target.checked);
                update({ muted: !e.target.checked });
              }}
            />
          }
          label="Sounds"
        />
        <KitButton onClick={() => setSettingsOpen(false)}>Back to the quilt</KitButton>
      </KitDialog>

      <KitDialog
        game={game}
        open={confirmNew}
        onClose={() => setConfirmNew(false)}
        icon={faShuffle}
        title="Start a new quilt?">
        <p className="dg-subtitle">You won't be able to come back to this one.</p>
        <div className="dg-row">
          <KitButton variant="neutral" onClick={() => setConfirmNew(false)}>
            Keep playing
          </KitButton>
          <KitButton onClick={newQuilt}>New quilt</KitButton>
        </div>
      </KitDialog>
    </GameShell>
  );
}
