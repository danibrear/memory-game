import {
  faArrowsUpDownLeftRight,
  faCheck,
  faChevronLeft,
  faChevronRight,
  faChildren,
  faClockRotateLeft,
  faDice,
  faDoorOpen,
  faExpand,
  faFaceSmile,
  faFlag,
  faGift,
  faHandPointer,
  faHeart,
  faRotateLeft,
  faEnvelope,
  faIceCream,
  faMagnifyingGlass,
  faWandMagicSparkles,
  faLock,
  faMap,
  faMagnifyingGlassMinus,
  faMagnifyingGlassPlus,
  faPen,
  faPlay,
  faRoad,
  faStar,
  faArrowUp,
  faTrashCan,
  faTriangleExclamation,
  faUserPlus,
  faVolumeHigh,
  faVolumeXmark,
  faXmark,
  type IconDefinition,
  faPersonRunning,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { TextField } from "@mui/material";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import {
  Banner,
  ChoiceGroup,
  GameShell,
  getGame,
  KitButton,
  KitDialog,
  Panel,
  StartScreen,
  StatPill,
} from "~/components/game/GameKit";
import { setMuted, sfx, unlockAudio } from "~/games/playground/audio";
import {
  COLS,
  HAIR_COLORS,
  HAIR_STYLES,
  NAME_MAX,
  PANTS_COLORS,
  CHUNK,
  PIECES,
  PIECE_ORDER,
  ROWS,
  SHIRT_COLORS,
  SKIN_TONES,
  TRUCK_PARK_X,
  TRUCK_W,
  VISITOR_NAMES,
  MAX_LEVEL,
  canUpgrade,
  levelName,
  upgradeCost,
  type HairStyle,
  type KidLook,
  type PieceId,
} from "~/games/playground/config";
import {
  addKid,
  buyPlot,
  canAfford,
  canBuyPlot,
  chunkOf,
  collectSparkle,
  createPark,
  deserialize,
  inBounds,
  inRect,
  isUnlocked,
  kidById,
  maxVisitors,
  movePiece,
  nextLandPrice,
  nextStarAt,
  nextUnlock,
  ownedBounds,
  parkScore,
  parkStars,
  offlineSmiles,
  pieceAt,
  upgradePiece,
  pieceByUid,
  placePiece,
  randomLook,
  callTruck,
  canPlace,
  closeTruck,
  restoreLayout,
  sameLayout,
  snapshotLayout,
  type Layout,
  findToys,
  finishPuzzle,
  finishTag,
  groupSize,
  MERGED_NAMES,
  lostKid,
  type VendorKind,
  holdTruck,
  serveKid,
  truckFans,
  rectOf,
  removeInRect,
  removePiece,
  sendHome,
  serialize,
  setPath,
  step,
  unlock,
  type Park,
  type Rect,
  type SavedPark,
} from "~/games/playground/engine";
import {
  drawPieceIcon,
  drawScene,
  kidAtPoint,
  plotAtPoint,
  sparkleAtPoint,
  truckAtPoint,
  drawPostcard,
  TOP,
  toTile,
  VIEW_H,
  VIEW_W,
  type Overlay,
} from "~/games/playground/render";
import { KidPortrait } from "~/games/playground/KidPortrait";
import { BalloonShop } from "~/games/playground/BalloonShop";
import { LostAndFound } from "~/games/playground/LostAndFound";
import type { TagPlayer } from "~/games/playground/tag";
import { TagGame } from "~/games/playground/TagGame";
import { PicturePuzzle } from "~/games/playground/PicturePuzzle";
import { puzzleLevel, type PuzzleLevel } from "~/games/playground/puzzle";
import { pairsFor } from "~/games/playground/memory";
import { ScoopShop, type Customer } from "~/games/playground/ScoopShop";
import { lineLength } from "~/games/playground/scoops";
import { activeGoals, claimGift, claimGoal, giftReady, giftValue, readyGoals } from "~/games/playground/goals";
import { createPlaygroundVault, DEFAULT_NAME, type Save, type SavePoint } from "~/games/playground/saves";
import { POINT_LABEL } from "~/storage/saveVault";
import { storage } from "~/utils/storage";
import playgroundStyles from "~/styles/playground.css?url";
import type { Route } from "./+types/playground";

export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: playgroundStyles }];

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Playground Pals - Games by DaniB" },
    {
      name: "description",
      content: "Design your own playground, add kids, and watch them run, climb, swing and slide!",
    },
  ];
}

/** Tile size we aim for at the starting zoom, in CSS pixels. */
const COMFY_TILE = 40;
const MAX_ZOOM = 3;

/** The save file and its restore points. Nothing in it leaves this device. */
const vault = createPlaygroundVault(storage);

/** What the start screen says about the save it found, if anything needs saying. */
type SaveNote = { kind: "recovered" | "restored"; when: number } | { kind: "broken" };

const WHEN = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const DAY = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
const TIME = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function saveNoteText(note: SaveNote): string {
  switch (note.kind) {
    case "recovered":
      return `We couldn't open your last save, so we brought back your playground from ${WHEN.format(note.when)}.`;
    case "restored":
      return `Your playground from ${WHEN.format(note.when)} is back!`;
    case "broken":
      return "We couldn't open your saved playground, so this is a new one. A copy of the old one is kept on this device.";
  }
}

type Tool =
  | { kind: "look" }
  | { kind: "land" }
  | { kind: "piece"; type: PieceId }
  | { kind: "path" }
  | { kind: "move" }
  | { kind: "remove" };

interface Draft {
  /** Editing an existing kid, or null for a new one. */
  id: number | null;
  name: string;
  look: KidLook;
  favorite: PieceId | null;
}

function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

const HINTS: Record<Tool["kind"], string> = {
  look: "Tap a kid to say hi, or tap equipment to upgrade it. Drag to look around, and pinch or use the + and − buttons to zoom.",
  piece: "Click the grass to build one. Small things like bushes and flowers can be dragged out in a row. Click it again in the tray when you're done.",
  path: "Tap or drag to draw paths for free. Kids love walking on them! To erase a path, use Remove.",
  move: "Tap something to pick it up, then tap where it should go. Moving is free.",
  remove: "Tap something or a path to take it away, or drag a box to clear lots at once. You get half its smiles back.",
  land: "Tap a yellow plot next to your park to buy it and make your playground bigger!",
};

/** On touch screens there's no hover, so building shows a preview first. */
const TOUCH_PIECE_HINT = "Tap where it should go, then tap it again to build. Drag to look around.";
const TOUCH_PLANT_HINT = "Tap or drag to plan lots of them, then tap one again (or press Build). Two fingers move the map.";

/** Touch building: where the planned pieces will go, waiting for a second tap or Build. */
interface Pending {
  type: PieceId;
  spots: { x: number; y: number }[];
}
/** Small pieces (one tile) can be planned and built many at a time, like paths. */
const isMulti = (type: PieceId) => PIECES[type].w === 1 && PIECES[type].h === 1;
const plural = (name: string) => (/s$/.test(name) ? name : /(sh|ch|x)$/.test(name) ? `${name}es` : `${name}s`);
const MAX_PLANNED = 40;

// ─── Small pieces of UI ───────────────────────────────────────────────────────

function PieceIcon({ type, size = 56, level = 0 }: { type: PieceId; size?: number; level?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPieceIcon(ctx, type, size, level);
  }, [type, size, level]);
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden />;
}

function Swatches({
  label,
  colors,
  value,
  onChange,
}: {
  label: string;
  colors: readonly string[];
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <div className="pg-field">
      <span className="pg-field-label">{label}</span>
      <div className="pg-swatches" role="radiogroup" aria-label={label}>
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={c === value}
            aria-label={`${label} ${c}`}
            className={cx("pg-swatch", c === value && "is-on")}
            style={{ "--sw": c } as CSSProperties}
            onClick={() => onChange(c)}
          />
        ))}
      </div>
    </div>
  );
}

function ToolButton({
  icon,
  label,
  active,
  onClick,
}: {
  icon: IconDefinition;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={cx("pg-tool", active && "is-on")} aria-pressed={active} onClick={onClick}>
      <FontAwesomeIcon icon={icon} />
      <span>{label}</span>
    </button>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function PlaygroundPals() {
  const game = getGame("playground");

  const [started, setStarted] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [parkName, setParkName] = useState(DEFAULT_NAME);
  const [tool, setTool] = useState<Tool>({ kind: "look" });
  /** Last input was a finger or pencil (no hover), so building asks first. */
  const [touchMode, setTouchMode] = useState(false);
  /** Touch building: the spot picked, waiting for Build or Cancel. */
  const [pending, setPendingState] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  /** Undo history: how the layout looked before each change, and the smiles it cost or paid. */
  const undoRef = useRef<{ layout: Layout; delta: number; label: string }[]>([]);
  const undoStart = useRef<{ layout: Layout; smiles: number; label: string } | null>(null);
  const [undoCount, setUndoCount] = useState(0);
  const [frame, setFrame] = useState({ w: 0, h: 0, fit: 0 });
  const [zoom, setZoom] = useState(1);
  const [plotAsk, setPlotAsk] = useState<{ cx: number; cy: number; price: number } | null>(null);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [tray, setTray] = useState({ left: false, right: false });
  const trayRef = useRef<HTMLDivElement>(null);
  const [removeAsk, setRemoveAsk] = useState<{ rect: Rect; pieces: number; paths: number; refund: number } | null>(null);
  const [hud, setHud] = useState({ smiles: 0, kids: 0, own: 0 });
  /** The truck is parked and open for business (for the HUD button). */
  const [truckOpen, setTruckOpen] = useState<VendorKind | null>(null);
  const [shop, setShop] = useState<{ kind: VendorKind; line: Customer[] } | null>(null);
  /** Name of the kid who lost their toys (for the HUD button). */
  const [lostName, setLostName] = useState<string | null>(null);
  const lostNameRef = useRef<string | null>(null);
  const [lost, setLost] = useState<{ kid: Customer; pairs: number } | null>(null);
  const [puzzle, setPuzzle] = useState<{ image: string; size: PuzzleLevel } | null>(null);
  const [tag, setTag] = useState<{ player: TagPlayer; others: TagPlayer[] } | null>(null);
  const shopRef = useRef(false);
  const truckOpenRef = useRef<VendorKind | null>(null);
  shopRef.current = shop !== null || puzzle !== null || tag !== null;
  const [selectedKid, setSelectedKid] = useState<number | null>(null);
  /** Equipment tapped in Look mode, to show its upgrade card. */
  const [selectedPiece, setSelectedPiece] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  /** The kid as the creator opened, to tell whether anything changed. */
  const draftStart = useRef("");
  const [askDiscard, setAskDiscard] = useState(false);
  const [unlockAsk, setUnlockAsk] = useState<PieceId | null>(null);
  const [away, setAway] = useState<{ smiles: number; hours: number } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [saveNote, setSaveNote] = useState<SaveNote | null>(null);
  /** Older copies of the park she can go back to, newest first. */
  const [points, setPoints] = useState<SavePoint[]>([]);
  const [savesOpen, setSavesOpen] = useState(false);
  /** The restore point waiting for a "Yes, go back". */
  const [pickedPoint, setPickedPoint] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const parkRef = useRef<Park | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLDivElement>(null);
  const [playH, setPlayH] = useState(0);
  const overlayRef = useRef<Overlay>({ kind: "none" });
  const toolRef = useRef<Tool>(tool);
  const selectedRef = useRef<number | null>(null);
  const nameRef = useRef(parkName);
  const mutedRef = useRef(muted);
  const camRef = useRef({ x: 0, y: 0 });
  const zoomReady = useRef(false);
  /** Fingers / mouse currently down on the park, in view pixels. */
  const pointers = useRef(new Map<number, { vx: number; vy: number }>());
  /** What the current press is doing. */
  const gesture = useRef<{
    down: boolean;
    pathMode: boolean | null;
    picked: { uid: number; dx: number; dy: number; fromX: number; fromY: number } | null;
    boxFrom: { x: number; y: number } | null;
    lookFrom: { vx: number; vy: number; panning: boolean } | null;
    pinch: { dist: number; mid: { x: number; y: number }; zoom: number } | null;
    /** Touch building: dragging the preview (ghost) or panning the map. */
    touchPiece: { vx: number; vy: number; ghost: boolean; offX: number; offY: number; moved: boolean; painting: boolean } | null;
    /** Mouse planting: small pieces built along a drag, like paths. */
    mousePlant: boolean;
  }>({ down: false, pathMode: null, picked: null, boxFrom: null, lookFrom: null, pinch: null, touchPiece: null, mousePlant: false });

  toolRef.current = tool;
  selectedRef.current = selectedKid;
  nameRef.current = parkName;
  mutedRef.current = muted;

  const showToast = (text: string) => setToast({ id: Date.now(), text });
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  // ── Saving ──
  const save = useCallback(() => {
    const park = parkRef.current;
    // Nothing is open yet, so there is nothing to save over the old park.
    if (!park) return;
    const data: Save = {
      park: serialize(park, Date.now()),
      muted: mutedRef.current,
      name: nameRef.current,
    };
    vault.write(data);
  }, []);

  // ── Load (client only) ──
  useEffect(() => {
    const { status, save: stored, from } = vault.load();
    if (status === "recovered" && from) setSaveNote({ kind: "recovered", when: from.t });
    if (status === "broken") setSaveNote({ kind: "broken" });
    setPoints(vault.points());
    if (stored?.muted) {
      setMutedState(true);
      setMuted(true);
    }
    if (stored?.name) setParkName(stored.name);
    let park: Park;
    if (stored?.park) {
      park = deserialize(stored.park);
      const elapsed = Date.now() - (stored.park.lastSeen ?? Date.now());
      const gain = offlineSmiles(park, elapsed);
      if (gain > 0) {
        park.smiles += gain;
        park.totalSmiles += gain;
        setAway({ smiles: gain, hours: elapsed / 3600000 });
      }
    } else {
      park = createPark();
    }
    parkRef.current = park;
    // Dev only: poke the park from the console, e.g. __playground.callTruck("balloon").
    if (import.meta.env.DEV) {
      (window as unknown as { __playground?: unknown }).__playground = {
        park,
        callTruck: (k?: VendorKind) => callTruck(park, k),
        loseToys: () => (park.nextLost = park.time),
        build: (type: PieceId, x: number, y: number) => placePiece(park, type, x, y, true),
        /** Where a tile's center is on screen (client pixels), for tests. */
        screenOf: (x: number, y: number) => {
          const r = document.querySelector(".pg-canvas")!.getBoundingClientRect();
          const c = cellRef.current;
          return { x: r.left + (x + 0.5) * c - camRef.current.x, y: r.top + (y + 0.5 + TOP) * c - camRef.current.y };
        },
      };
    }
    setHud({ smiles: park.smiles, kids: park.kids.length, own: park.kids.filter((k) => k.own).length });
  }, []);

  useEffect(() => {
    const onHide = () => save();
    const onVis = () => document.visibilityState === "hidden" && save();
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVis);
    const every = window.setInterval(save, 5000);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(every);
      save();
    };
  }, [save]);

  // ── Sizing & camera ──
  const measure = useCallback(() => {
    const play = playRef.current;
    if (play) {
      // Fit HUD + park + tray in one screen so nothing needs scrolling.
      const top = play.getBoundingClientRect().top + window.scrollY;
      setPlayH(Math.max(460, Math.floor(window.innerHeight - top - 6)));
    }
    const box = boxRef.current;
    if (!box) return;
    const w = box.clientWidth;
    const h = Math.max(240, box.clientHeight);
    const fit = Math.min(w / VIEW_W, h / VIEW_H);
    setFrame({ w, h, fit });
  }, []);

  useEffect(() => {
    if (!started) return;
    measure();
    const ro = new ResizeObserver(measure);
    if (boxRef.current) ro.observe(boxRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [started, measure]);

  const cellFor = (z: number) => Math.max(14, Math.round(frame.fit * z));
  const cell = cellFor(zoom);
  const view = {
    w: Math.floor(Math.min(frame.w, VIEW_W * cell)),
    h: Math.floor(Math.min(frame.h, VIEW_H * cell)),
  };
  const viewRef = useRef(view);
  viewRef.current = view;
  const cellRef = useRef(cell);
  cellRef.current = cell;

  const clampCam = (c: { x: number; y: number }, s: number, v = viewRef.current) => ({
    x: Math.max(0, Math.min(VIEW_W * s - v.w, c.x)),
    y: Math.max(0, Math.min(VIEW_H * s - v.h, c.y)),
  });

  // Keep the camera inside the world whenever the size changes.
  useEffect(() => {
    camRef.current = clampCam(camRef.current, cell, view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cell, view.w, view.h]);

  // Pick a comfy starting zoom (kids big enough to tap) and look at the park.
  // Declared after the clamp above so it wins within the same commit, and
  // re-run on resizes until the player moves the camera themselves.
  useEffect(() => {
    if (!started || !frame.fit || zoomReady.current) return;
    focusPark(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, frame]);

  /** Zoom keeping the world point under (ax, ay) — view pixels — in place. */
  const zoomAt = useCallback(
    (next: number, ax?: number, ay?: number) => {
      const z = Math.min(MAX_ZOOM, Math.max(1, next));
      const oldS = cellRef.current;
      const newS = cellFor(z);
      const v = viewRef.current;
      const px = ax ?? v.w / 2;
      const py = ay ?? v.h / 2;
      const nv = { w: Math.min(frame.w, VIEW_W * newS), h: Math.min(frame.h, VIEW_H * newS) };
      const wx = (camRef.current.x + px) / oldS;
      const wy = (camRef.current.y + py) / oldS;
      camRef.current = clampCam({ x: wx * newS - px, y: wy * newS - py }, newS, nv);
      zoomReady.current = true;
      setZoom(z);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [frame],
  );
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  /** Zoom and pan so the land the park owns fills the view. */
  function focusPark(comfy = false, pad = 0) {
    const park = parkRef.current;
    if (!park || !frame.fit) return;
    const o = ownedBounds(park);
    const b = {
      x0: Math.max(0, o.x0 - pad),
      y0: Math.max(0, o.y0 - pad),
      x1: Math.min(COLS - 1, o.x1 + pad),
      y1: Math.min(ROWS - 1, o.y1 + pad),
    };
    const bw = b.x1 - b.x0 + 2;
    const bh = b.y1 - b.y0 + 2 + (b.y1 >= ROWS - 1 ? 1 : 0) + (b.y0 === 0 ? TOP : 0);
    let z = Math.min(frame.w / (bw * frame.fit), frame.h / (bh * frame.fit));
    if (comfy) z = Math.max(z, COMFY_TILE * 0.8 / frame.fit);
    z = Math.min(MAX_ZOOM, Math.max(1, z));
    const s = cellFor(z);
    const v = { w: Math.min(frame.w, VIEW_W * s), h: Math.min(frame.h, VIEW_H * s) };
    const cx = ((b.x0 + b.x1 + 1) / 2) * s;
    const cy = ((b.y0 + b.y1 + 1) / 2 + TOP + 0.5) * s;
    camRef.current = clampCam({ x: cx - v.w / 2, y: cy - v.h / 2 }, s, v);
    setZoom(z);
  }

  // Wheel: pinch on a trackpad (ctrl+wheel) zooms; plain scroll pans when zoomed in.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!started || !canvas) return;
    const onWheel = (e: WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (e.ctrlKey) {
        e.preventDefault();
        zoomAt(zoomRef.current * Math.exp(-e.deltaY * 0.01), e.clientX - rect.left, e.clientY - rect.top);
        return;
      }
      const s = cellRef.current;
      const v = viewRef.current;
      const canPanX = VIEW_W * s > v.w + 1;
      const canPanY = VIEW_H * s > v.h + 1;
      if (!canPanX && !canPanY) return;
      const before = camRef.current;
      const after = clampCam({ x: before.x + e.deltaX, y: before.y + e.deltaY }, s);
      // Let the page scroll once the park can't scroll any further that way.
      if (after.x === before.x && after.y === before.y) return;
      e.preventDefault();
      camRef.current = after;
      zoomReady.current = true;
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, zoomAt]);

  // ── Game loop ──
  useEffect(() => {
    if (!started) return;
    const canvas = canvasRef.current;
    const park = parkRef.current;
    if (!canvas || !park || !view.w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = view.w * dpr;
    canvas.height = view.h * dpr;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    let last = performance.now();
    let lastSmiles = park.smiles;
    let lastKids = park.kids.length;
    truckOpenRef.current = null;
    lostNameRef.current = null;
    let hadTruck = !!park.truck;
    let glide: { x: number; y: number } | null = null;

    const tick = (t: number) => {
      const dt = t - last;
      last = t;
      const ev = step(park, dt);
      if (ev.plays) sfx.smile();
      if (ev.arrived.length) sfx.hello();
      if (ev.unlockable) showToast("🎁 You can unlock something new!");
      if (ev.superStar) {
        sfx.unlock();
        showToast("👑 A Super Star is visiting! Double smiles while they're here.");
      }
      if (ev.newStars) {
        sfx.unlock();
        showToast(`⭐ Your park is now ${ev.newStars} stars! Kids earn more smiles.`);
      }
      if (ev.truckArrived) {
        if (park.truck?.kind === "balloon") {
          sfx.cart();
          showToast("🎈 The balloon cart is here! Tap it to make balloon bunches.");
        } else if (park.truck?.kind === "mail") {
          sfx.hello();
          showToast("✉️ The mail carrier brought a postcard puzzle of your playground! Tap the van.");
        } else {
          sfx.truck();
          showToast("🍦 The ice cream truck is here! Tap it to make ice cream.");
        }
      }
      if (shopRef.current) holdTruck(park);
      // Here comes the truck: glide the camera so its parking spot is in view.
      if (park.truck && !hadTruck) {
        const bottom = VIEW_H * cell;
        const left = TRUCK_PARK_X * cell - cell;
        const right = (TRUCK_PARK_X + TRUCK_W + 1) * cell;
        const c = camRef.current;
        const want = {
          x: right > c.x + view.w ? right - view.w : left < c.x ? left : c.x,
          y: bottom > c.y + view.h ? bottom - view.h : c.y,
        };
        if (want.x !== c.x || want.y !== c.y) glide = clampCam(want, cell, view);
      }
      hadTruck = !!park.truck;
      if (glide) {
        const c = camRef.current;
        const k = Math.min(1, dt / 220);
        camRef.current = { x: c.x + (glide.x - c.x) * k, y: c.y + (glide.y - c.y) * k };
        if (Math.abs(glide.x - camRef.current.x) < 0.5 && Math.abs(glide.y - camRef.current.y) < 0.5) {
          camRef.current = glide;
          glide = null;
        }
        if (pointers.current.size) glide = null;
      }
      const open = park.truck?.phase === "parked" && !park.truck.done ? park.truck.kind : null;
      if (open !== truckOpenRef.current) {
        truckOpenRef.current = open;
        setTruckOpen(open);
      }
      if (ev.kidLost) {
        sfx.lost();
        showToast(`😢 ${ev.kidLost.name} lost their toys! Tap them to help.`);
      }
      const lostNow = lostKid(park)?.name ?? null;
      if (lostNow !== lostNameRef.current) {
        lostNameRef.current = lostNow;
        setLostName(lostNow);
      }
      if (selectedRef.current !== null && !kidById(park, selectedRef.current)) setSelectedKid(null);
      if (park.smiles !== lastSmiles || park.kids.length !== lastKids) {
        lastSmiles = park.smiles;
        lastKids = park.kids.length;
        setHud({ smiles: park.smiles, kids: park.kids.length, own: park.kids.filter((k) => k.own).length });
      }
      drawScene(ctx, park, {
        s: cell,
        cam: camRef.current,
        dpr,
        t,
        name: nameRef.current,
        view,
        overlay: overlayRef.current,
        selectedKid: selectedRef.current,
        showPlots: toolRef.current.kind === "land",
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, cell, view.w, view.h]);

  // The info card re-reads the selected kid a few times a second.
  useEffect(() => {
    if (selectedKid === null) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 400);
    return () => clearInterval(id);
  }, [selectedKid]);

  const refreshHud = () => {
    const park = parkRef.current;
    if (park) setHud({ smiles: park.smiles, kids: park.kids.length, own: park.kids.filter((k) => k.own).length });
  };

  // ── Tools ──
  // ── Visiting carts (ice cream truck, balloon cart) ──
  function openShop() {
    const park = parkRef.current;
    if (!park) return;
    if (park.truck?.phase !== "parked" || park.truck.done) {
      sfx.tap();
      showToast(
        park.truck
          ? park.truck.kind === "balloon"
            ? "The balloon cart is on its way! 🎈"
            : "The truck is on its way! 🍦"
          : "The ice cream truck and balloon cart take turns visiting every few minutes.",
      );
      return;
    }
    const kind = park.truck.kind;
    if (kind === "mail") {
      unlockAudio();
      sfx.tap();
      setSelectedKid(null);
      setPuzzle({ image: drawPostcard(park, nameRef.current), size: puzzleLevel(park.puzzleLevel) });
      return;
    }
    unlockAudio();
    sfx.tap();
    const fans = truckFans(park);
    const want = lineLength(fans.length);
    const others = park.kids.filter((k) => !k.treat && !fans.includes(k) && k.state !== "exit" && k.state !== "leave");
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    const kids = [...fans, ...others].slice(0, want);
    const line: Customer[] = kids.map((k) => ({ id: k.id, name: k.name, look: k.look }));
    // Passers-by on the street fill out a short line.
    for (let i = 0; line.length < want; i++) {
      line.push({ id: -1 - i, name: VISITOR_NAMES[Math.floor(Math.random() * VISITOR_NAMES.length)], look: randomLook() });
    }
    setSelectedKid(null);
    setShop({ kind, line });
  }

  const onShopServe = (id: number, smiles: number, balloon?: string) => {
    const park = parkRef.current;
    if (!park) return;
    serveKid(park, id, smiles, balloon);
    refreshHud();
  };

  // ── Picture puzzle (from the mail carrier) ──
  const puzzleUp = useRef(false);
  const onPuzzleSolved = (smiles: number, misses: number) => {
    const park = parkRef.current;
    if (!park || !puzzle) return;
    const pieces = puzzle.size.cols * puzzle.size.rows;
    const before = park.puzzleLevel;
    // Quietly adjusts the next puzzle: harder after a clean solve, easier after a tricky one.
    puzzleUp.current = finishPuzzle(park, smiles, { pieces, misses }) > before;
    refreshHud();
    save();
  };
  const onPuzzleClose = (solved: boolean) => {
    setPuzzle(null);
    if (solved)
      showToast(
        puzzleUp.current
          ? "🧩 You're a puzzle pro! The next postcard will be a trickier one."
          : "✉️ What a great postcard! The mail carrier will bring another one soon.",
      );
    puzzleUp.current = false;
  };

  // ── Upgrades ──
  const upgradeSelected = (uid: number) => {
    const park = parkRef.current;
    const piece = park ? pieceByUid(park, uid) : null;
    if (!park || !piece) return;
    const cost = upgradeCost(piece.type, piece.level);
    if (park.smiles < cost) {
      sfx.nope();
      showToast(`You need ${cost - park.smiles} more smiles to upgrade the ${levelName(piece.type, piece.level)}.`);
      return;
    }
    const before = levelName(piece.type, piece.level);
    if (!upgradePiece(park, uid)) return;
    sfx.unlock();
    const d = PIECES[piece.type];
    park.floaters.push({ x: piece.x + d.w / 2, y: piece.y + d.h / 2, z: 1.6, text: "⭐", ms: 0 });
    showToast(`⭐ The ${before} is now the ${levelName(piece.type, piece.level)}!`);
    refreshHud();
    save();
  };

  // ── Tag ──
  const canTag = hud.kids >= 1;
  function openTag() {
    const park = parkRef.current;
    if (!park || park.kids.length < 1) return;
    unlockAudio();
    sfx.hello();
    // She plays as her own kid (the first one she made), and up to four
    // other kids from the park join in.
    const me = park.kids.find((k) => k.own) ?? park.kids[0];
    const others = park.kids
      .filter((k) => k.id !== me.id)
      .map((k) => ({ k, r: Math.random() }))
      .sort((a, b) => a.r - b.r)
      .slice(0, 4)
      .map(({ k }) => ({ name: k.name, look: k.look }));
    // Tag needs a few runners, so friends from the neighborhood fill in.
    const used = new Set([me.name, ...others.map((o) => o.name)]);
    const extra = VISITOR_NAMES.filter((n) => !used.has(n)).sort(() => Math.random() - 0.5);
    while (others.length < 3 && extra.length) others.push({ name: extra.pop()!, look: randomLook() });
    setTag({ player: { name: me.name, look: me.look }, others });
  }
  const onTagFinish = (smiles: number) => {
    setTag(null);
    const park = parkRef.current;
    if (!park) return;
    const gain = finishTag(park, smiles);
    refreshHud();
    save();
    if (gain > 0) showToast(`🏃 Great game of tag! +${gain} smiles`);
  };

  // ── Lost & Found ──
  function openLost(id?: number) {
    const park = parkRef.current;
    if (!park) return;
    const k = id !== undefined ? kidById(park, id) : lostKid(park);
    if (!k || !k.lost) return;
    unlockAudio();
    sfx.tap();
    setSelectedKid(null);
    setLost({ kid: { id: k.id, name: k.name, look: k.look }, pairs: pairsFor(park.toysFound) });
  }
  const onToysFound = (smiles: number) => {
    const park = parkRef.current;
    if (!park || !lost) return;
    findToys(park, lost.kid.id, smiles);
    refreshHud();
    save();
  };

  const onShopClose = (finished: boolean) => {
    const park = parkRef.current;
    setShop(null);
    if (!park) return;
    if (finished) {
      closeTruck(park);
      showToast(
        shop?.kind === "balloon"
          ? "🎈 What a lot of balloons! The cart will be back soon."
          : "🍦 Thanks for scooping! The truck will be back soon.",
      );
    }
    save();
  };

  const chooseTool = (next: Tool) => {
    unlockAudio();
    sfx.tap();
    const same =
      next.kind === tool.kind && (next.kind !== "piece" || (tool.kind === "piece" && tool.type === next.type));
    setTool(same ? { kind: "look" } : next);
    // Shopping for land: step back so the plots around the park are in view.
    if (!same && next.kind === "land") focusPark(false, CHUNK);
    gesture.current.picked = null;
    pendingRef.current = null;
    setPendingState(null);
    overlayRef.current = { kind: "none" };
    if (next.kind !== "look") {
      setSelectedKid(null);
      setSelectedPiece(null);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTool({ kind: "look" });
        gesture.current.picked = null;
        pendingRef.current = null;
        setPendingState(null);
        overlayRef.current = { kind: "none" };
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        undoKey.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const tapPiece = (type: PieceId) => {
    const park = parkRef.current;
    if (!park) return;
    if (isUnlocked(park, type)) {
      if (!canAfford(park, type) && !(tool.kind === "piece" && tool.type === type)) {
        sfx.nope();
        showToast(`You need ${PIECES[type].build - park.smiles} more smiles to build a ${PIECES[type].name}.`);
      }
      chooseTool({ kind: "piece", type });
      return;
    }
    unlockAudio();
    if (park.smiles >= PIECES[type].cost) setUnlockAsk(type);
    else {
      sfx.nope();
      showToast(`Earn ${PIECES[type].cost - park.smiles} more smiles to unlock the ${PIECES[type].name}.`);
    }
  };

  const confirmUnlock = () => {
    const park = parkRef.current;
    if (!park || !unlockAsk) return;
    if (unlock(park, unlockAsk)) {
      sfx.unlock();
      refreshHud();
      setTool({ kind: "piece", type: unlockAsk });
      showToast(`${PIECES[unlockAsk].name} unlocked! Each one costs ${PIECES[unlockAsk].build} smiles to build.`);
      save();
    }
    setUnlockAsk(null);
  };

  // ── Pointer input on the park ──
  const pointFrom = (e: { clientX: number; clientY: number }) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { vx: e.clientX - rect.left, vy: e.clientY - rect.top };
  };

  const tileAt = (vx: number, vy: number) => {
    const px = vx + camRef.current.x;
    const py = vy + camRef.current.y;
    const t = toTile(px, py, cell);
    return { px, py, x: Math.floor(t.x), y: Math.floor(t.y) };
  };
  type Hit = ReturnType<typeof tileAt>;

  /** Top-left tile for a piece centred under the pointer. */
  const anchorFor = (type: PieceId, x: number, y: number) => {
    const d = PIECES[type];
    return { x: x - Math.floor((d.w - 1) / 2), y: y - Math.floor((d.h - 1) / 2) };
  };

  // ── Undo ──
  const undoKey = useRef(() => {});
  const beginUndo = (label: string) => {
    const park = parkRef.current;
    if (park) undoStart.current = { layout: snapshotLayout(park), smiles: park.smiles, label };
  };
  /** Keep the change in the undo history if anything actually changed. */
  const commitUndo = (countSmiles = true) => {
    const park = parkRef.current;
    const b = undoStart.current;
    undoStart.current = null;
    if (!park || !b || sameLayout(b.layout, snapshotLayout(park))) return;
    undoRef.current.push({ layout: b.layout, delta: countSmiles ? park.smiles - b.smiles : 0, label: b.label });
    if (undoRef.current.length > 40) undoRef.current.shift();
    setUndoCount(undoRef.current.length);
  };
  const undo = () => {
    const park = parkRef.current;
    const last = undoRef.current.pop();
    setUndoCount(undoRef.current.length);
    if (!park || !last) return;
    restoreLayout(park, last.layout);
    // Building cost smiles (negative delta) comes back in full; refunds are taken back.
    park.smiles = Math.max(0, park.smiles - last.delta);
    gesture.current.picked = null;
    sfx.remove();
    showToast(`↩️ Undid ${last.label}`);
    refreshHud();
    save();
  };

  undoKey.current = undo;

  // ── Building ──
  /** After building: cheer when flowers, bushes or ponds grow together. Returns true if it said something. */
  const cheerMerge = (type: PieceId, uids: number[]) => {
    const park = parkRef.current;
    const merged = MERGED_NAMES[type];
    if (!park || !merged || !uids.length) return false;
    const joined = Math.max(...uids.map((u) => groupSize(park, u)));
    if (joined < 2) return false;
    sfx.hello();
    showToast(joined === 2 ? `✨ They grew together into a ${merged}!` : `✨ Your ${merged} grew even bigger! (${joined} joined up)`);
    return true;
  };

  /** Build one or more of a piece (one undo step). Stops when the smiles run out. */
  const buildMany = (type: PieceId, spots: { x: number; y: number }[]) => {
    const park = parkRef.current;
    if (!park) return false;
    const d = PIECES[type];
    if (!canAfford(park, type)) {
      sfx.nope();
      showToast(`You need ${d.build - park.smiles} more smiles to build a ${d.name}.`);
      return false;
    }
    beginUndo(spots.length > 1 ? `the ${plural(d.name).toLowerCase()}` : `the ${d.name.toLowerCase()}`);
    const built: number[] = [];
    let short = 0;
    for (const sp of spots) {
      if (!canAfford(park, type)) {
        short++;
        continue;
      }
      const pc = placePiece(park, type, sp.x, sp.y);
      if (pc) built.push(pc.uid);
    }
    commitUndo();
    if (!built.length) {
      sfx.nope();
      showToast("That doesn't fit there. Try an open spot!");
      return false;
    }
    sfx.place();
    const cheered = cheerMerge(type, built);
    if (short > 0 && !cheered) showToast(`Built ${built.length}! You need more smiles for the other ${short}.`);
    refreshHud();
    save();
    return true;
  };
  const buildAt = (type: PieceId, x: number, y: number) => buildMany(type, [{ x, y }]);

  /** Mouse planting: build a small piece where the drag goes (one undo step for the whole drag). */
  const plantedRef = useRef<number[]>([]);
  const plantWithMouse = (type: PieceId, x: number, y: number) => {
    const park = parkRef.current;
    if (!park || !canPlace(park, type, x, y)) return;
    if (!canAfford(park, type)) {
      if (!plantedRef.current.length) {
        sfx.nope();
        showToast(`You need ${PIECES[type].build - park.smiles} more smiles to build a ${PIECES[type].name}.`);
      }
      return;
    }
    const pc = placePiece(park, type, x, y);
    if (!pc) return;
    plantedRef.current.push(pc.uid);
    sfx.place();
    refreshHud();
  };

  const setPending = (next: Pending | null) => {
    const park = parkRef.current;
    if (next && !next.spots.length) next = null;
    pendingRef.current = next;
    setPendingState(next ? { type: next.type, spots: [...next.spots] } : null);
    if (!next || !park) {
      overlayRef.current = { kind: "none" };
      return;
    }
    // Green where it fits and there are smiles for it, red otherwise.
    let budget = Math.floor(park.smiles / PIECES[next.type].build);
    const marks = next.spots.map((sp) => {
      const fits = canPlace(park, next.type, sp.x, sp.y);
      const ok = fits && budget > 0;
      if (ok) budget--;
      return { ...sp, ok };
    });
    const [first, ...more] = marks;
    overlayRef.current = { kind: "place", type: next.type, x: first.x, y: first.y, afford: first.ok || !canPlace(park, next.type, first.x, first.y) ? undefined : false, more };
  };

  const confirmPending = () => {
    const pd = pendingRef.current;
    if (!pd) return;
    unlockAudio();
    if (buildMany(pd.type, pd.spots)) setPending(null);
  };

  /** Which planned spot (if any) a tile is on. Big pieces count the tile above too, where they're drawn. */
  const pendingSpotAt = (x: number, y: number) => {
    const pd = pendingRef.current;
    if (!pd) return -1;
    const d = PIECES[pd.type];
    return pd.spots.findIndex((sp) => x >= sp.x && x < sp.x + d.w && y >= sp.y - (d.h > 1 ? 1 : 0) && y < sp.y + d.h);
  };

  /** Add a spot to the plan for small pieces (skips taken tiles and repeats). */
  const planSpot = (type: PieceId, x: number, y: number) => {
    const park = parkRef.current;
    if (!park || !canPlace(park, type, x, y)) return false;
    const pd = pendingRef.current;
    const spots = pd && pd.type === type ? pd.spots : [];
    if (spots.some((sp) => sp.x === x && sp.y === y) || spots.length >= MAX_PLANNED) return false;
    setPending({ type, spots: [...spots, { x, y }] });
    return true;
  };

  const updateHover = (p: Hit) => {
    const park = parkRef.current;
    if (!park) return;
    const t = toolRef.current;
    const g = gesture.current;
    if (t.kind === "piece") {
      const a = anchorFor(t.type, p.x, p.y);
      overlayRef.current = { kind: "place", type: t.type, ...a, afford: canAfford(park, t.type) };
    } else if (t.kind === "path") {
      const inside = inBounds(p.x, p.y);
      overlayRef.current = inside ? { kind: "path", x: p.x, y: p.y, erase: false } : { kind: "none" };
    } else if (t.kind === "move") {
      if (g.picked) {
        const pc = pieceByUid(park, g.picked.uid);
        if (pc) overlayRef.current = { kind: "place", type: pc.type, x: p.x - g.picked.dx, y: p.y - g.picked.dy, ignoreUid: pc.uid };
      } else overlayRef.current = { kind: "pick", uid: pieceAt(park, p.x, p.y)?.uid ?? null };
    } else if (t.kind === "remove") {
      if (g.boxFrom) {
        const rect = rectOf(g.boxFrom, p);
        overlayRef.current = { kind: "box", rect, uids: inRect(park, rect).pieces.map((pc) => pc.uid) };
      } else overlayRef.current = { kind: "remove", uid: pieceAt(park, p.x, p.y)?.uid ?? null };
    } else overlayRef.current = { kind: "none" };
  };

  const paintPath = (x: number, y: number) => {
    const park = parkRef.current;
    const g = gesture.current;
    if (!park || g.pathMode === null) return;
    if (setPath(park, x, y, g.pathMode)) sfx.path();
  };

  const dropPicked = (x: number, y: number) => {
    const park = parkRef.current;
    const g = gesture.current;
    if (!park || !g.picked) return;
    beginUndo("the move");
    const ok = movePiece(park, g.picked.uid, x - g.picked.dx, y - g.picked.dy);
    commitUndo();
    if (ok) {
      sfx.place();
      save();
    } else sfx.nope();
    g.picked = null;
  };

  const finishBox = (to: Hit) => {
    const park = parkRef.current;
    const g = gesture.current;
    if (!park || !g.boxFrom) return;
    const rect = rectOf(g.boxFrom, to);
    const single = g.boxFrom.x === to.x && g.boxFrom.y === to.y;
    g.boxFrom = null;
    if (single) {
      const pc = pieceAt(park, to.x, to.y);
      if (pc) {
        beginUndo(`taking away the ${PIECES[pc.type].name.toLowerCase()}`);
        const back = removePiece(park, pc.uid);
        commitUndo();
        sfx.remove();
        if (back > 0) showToast(`+${back} smiles back`);
        refreshHud();
        save();
      } else if (inBounds(to.x, to.y) && park.paths[to.y * COLS + to.x] === 1) {
        beginUndo("erasing the path");
        setPath(park, to.x, to.y, false);
        commitUndo(false);
        sfx.remove();
        save();
      }
      updateHover(to);
      return;
    }
    const found = inRect(park, rect);
    overlayRef.current = { kind: "box", rect, uids: found.pieces.map((p) => p.uid) };
    if (!found.pieces.length && !found.paths) {
      overlayRef.current = { kind: "none" };
      return;
    }
    setRemoveAsk({ rect, pieces: found.pieces.length, paths: found.paths, refund: found.refund });
  };

  const confirmRemove = () => {
    const park = parkRef.current;
    if (!park || !removeAsk) return;
    beginUndo("clearing that area");
    removeInRect(park, removeAsk.rect);
    commitUndo();
    sfx.remove();
    if (removeAsk.refund > 0) showToast(`All cleared! +${removeAsk.refund} smiles back`);
    overlayRef.current = { kind: "none" };
    refreshHud();
    save();
    setRemoveAsk(null);
  };

  const cancelRemove = () => {
    overlayRef.current = { kind: "none" };
    setRemoveAsk(null);
  };

  const askPlot = (cx: number, cy: number) => {
    const park = parkRef.current;
    if (!park) return;
    sfx.tap();
    setPlotAsk({ cx, cy, price: nextLandPrice(park) });
  };

  const confirmPlot = () => {
    const park = parkRef.current;
    if (!park || !plotAsk) return;
    if (buyPlot(park, plotAsk.cx, plotAsk.cy)) {
      sfx.unlock();
      showToast("🎉 More room to play! Your playground just got bigger.");
      refreshHud();
      save();
    } else {
      sfx.nope();
      showToast(`You need ${plotAsk.price - park.smiles} more smiles for this land.`);
    }
    setPlotAsk(null);
  };

  const openGift = () => {
    const park = parkRef.current;
    if (!park) return;
    unlockAudio();
    const { streak } = giftValue(park, new Date());
    const got = claimGift(park, new Date());
    if (got) {
      sfx.unlock();
      showToast(`🎁 Daily gift: +${got} smiles!${streak > 1 ? ` ${streak} days in a row!` : ""}`);
      refreshHud();
      save();
    }
  };

  const claim = (id: string) => {
    const park = parkRef.current;
    if (!park) return;
    const got = claimGoal(park, id);
    if (got) {
      sfx.unlock();
      showToast(`🏁 Goal done! +${got} smiles`);
      refreshHud();
      save();
    }
  };

  const updateTrayArrows = useCallback(() => {
    const el = trayRef.current;
    if (!el) return;
    setTray({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    if (!started) return;
    updateTrayArrows();
    const el = trayRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateTrayArrows);
    ro.observe(el);
    return () => ro.disconnect();
  }, [started, updateTrayArrows]);

  const scrollTray = (dir: 1 | -1) => {
    const el = trayRef.current;
    if (!el) return;
    sfx.tap();
    el.scrollBy({ left: dir * Math.max(200, el.clientWidth * 0.75), behavior: "smooth" });
  };

  const startPinch = () => {
    const pts = [...pointers.current.values()];
    const g = gesture.current;
    g.pinch = {
      dist: Math.hypot(pts[0].vx - pts[1].vx, pts[0].vy - pts[1].vy) || 1,
      mid: { x: (pts[0].vx + pts[1].vx) / 2, y: (pts[0].vy + pts[1].vy) / 2 },
      zoom: zoomRef.current,
    };
    // A second finger cancels whatever the first one was doing.
    g.down = false;
    g.pathMode = null;
    g.boxFrom = null;
    g.lookFrom = null;
    g.touchPiece = null;
    if (pendingRef.current) setPending(pendingRef.current);
    else if (toolRef.current.kind !== "move") overlayRef.current = { kind: "none" };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    unlockAudio();
    const touch = e.pointerType !== "mouse";
    if (touch !== touchMode) setTouchMode(touch);
    const park = parkRef.current;
    if (!park) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const v = pointFrom(e);
    pointers.current.set(e.pointerId, v);
    const g = gesture.current;
    if (pointers.current.size === 2) {
      startPinch();
      return;
    }
    if (pointers.current.size > 2 || g.pinch) return;
    const p = tileAt(v.vx, v.vy);
    g.down = true;
    const t = toolRef.current;

    if (t.kind === "look") {
      g.lookFrom = { vx: v.vx, vy: v.vy, panning: false };
      return;
    }
    if (t.kind === "land") {
      // Same as look (drag to pan); the tap is handled on release.
      g.lookFrom = { vx: v.vx, vy: v.vy, panning: false };
      return;
    }
    if (t.kind === "piece") {
      if (e.pointerType === "mouse") {
        // A mouse shows the preview on hover, so a click builds right away.
        // Small pieces keep planting along a drag, like paths.
        const a = anchorFor(t.type, p.x, p.y);
        if (isMulti(t.type)) {
          g.mousePlant = true;
          beginUndo(`the ${plural(PIECES[t.type].name).toLowerCase()}`);
          plantWithMouse(t.type, a.x, a.y);
        } else buildAt(t.type, a.x, a.y);
        updateHover(p);
        return;
      }
      // Touch: nothing is built on the way down. Tap the plan again to build
      // it, grab a single preview to drag it, or drag to plan small pieces.
      const pd = pendingRef.current;
      const hit = pd && pd.type === t.type ? pendingSpotAt(p.x, p.y) : -1;
      const spot = hit >= 0 ? pd!.spots[hit] : null;
      g.touchPiece = { vx: v.vx, vy: v.vy, ghost: hit >= 0, offX: spot ? p.x - spot.x : 0, offY: spot ? p.y - spot.y : 0, moved: false, painting: false };
      return;
    }
    if (t.kind === "path") {
      if (!inBounds(p.x, p.y)) return;
      // The path tool only draws; erasing is the Remove tool's job, so a stray tap can't undo work.
      g.pathMode = true;
      beginUndo("the path");
      paintPath(p.x, p.y);
      updateHover(p);
      return;
    }
    if (t.kind === "move") {
      if (g.picked) {
        dropPicked(p.x, p.y);
      } else {
        const pc = pieceAt(park, p.x, p.y);
        if (pc) {
          sfx.tap();
          g.picked = { uid: pc.uid, dx: p.x - pc.x, dy: p.y - pc.y, fromX: p.x, fromY: p.y };
        }
      }
      updateHover(p);
      return;
    }
    if (t.kind === "remove") {
      g.boxFrom = {
        x: Math.max(0, Math.min(COLS - 1, p.x)),
        y: Math.max(0, Math.min(ROWS - 1, p.y)),
      };
      updateHover(p);
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const v = pointFrom(e);
    const g = gesture.current;
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, v);

    if (g.pinch && pointers.current.size >= 2) {
      const pts = [...pointers.current.values()];
      const dist = Math.hypot(pts[0].vx - pts[1].vx, pts[0].vy - pts[1].vy) || 1;
      const mid = { x: (pts[0].vx + pts[1].vx) / 2, y: (pts[0].vy + pts[1].vy) / 2 };
      // Pan with the fingers' midpoint, then zoom around it.
      camRef.current = clampCam({ x: camRef.current.x - (mid.x - g.pinch.mid.x), y: camRef.current.y - (mid.y - g.pinch.mid.y) }, cellRef.current);
      zoomReady.current = true;
      g.pinch.mid = mid;
      zoomAt(g.pinch.zoom * (dist / g.pinch.dist), mid.x, mid.y);
      return;
    }
    if (g.pinch) return;

    const p = tileAt(v.vx, v.vy);
    const t = toolRef.current.kind;
    if ((t === "look" || t === "land") && g.lookFrom) {
      const dx = v.vx - g.lookFrom.vx;
      const dy = v.vy - g.lookFrom.vy;
      if (!g.lookFrom.panning && Math.hypot(dx, dy) > 6) g.lookFrom.panning = true;
      if (g.lookFrom.panning) {
        camRef.current = clampCam({ x: camRef.current.x - dx, y: camRef.current.y - dy }, cellRef.current);
        zoomReady.current = true;
        g.lookFrom.vx = v.vx;
        g.lookFrom.vy = v.vy;
      }
      return;
    }
    if (t === "piece" && g.touchPiece) {
      const tp = g.touchPiece;
      const tl = toolRef.current;
      if (!tp.moved && Math.hypot(v.vx - tp.vx, v.vy - tp.vy) > 8) tp.moved = true;
      if (!tp.moved || tl.kind !== "piece") return;
      if (isMulti(tl.type)) {
        // Small pieces: drag to plan a row of them, like drawing a path.
        if (!tp.painting) {
          tp.painting = true;
          const start = tileAt(tp.vx, tp.vy);
          planSpot(tl.type, start.x, start.y);
        }
        planSpot(tl.type, p.x, p.y);
      } else if (tp.ghost) {
        // Slide the preview around under the finger.
        const nx = p.x - tp.offX;
        const ny = p.y - tp.offY;
        const pd = pendingRef.current;
        const cur = pd?.spots[0];
        if (cur && (cur.x !== nx || cur.y !== ny)) setPending({ type: tl.type, spots: [{ x: nx, y: ny }] });
      } else {
        camRef.current = clampCam({ x: camRef.current.x - (v.vx - tp.vx), y: camRef.current.y - (v.vy - tp.vy) }, cellRef.current);
        zoomReady.current = true;
        tp.vx = v.vx;
        tp.vy = v.vy;
      }
      return;
    }
    if (e.pointerType !== "mouse" && t === "piece") return;
    if (t === "piece" && g.down && g.mousePlant) {
      const tl = toolRef.current;
      if (tl.kind === "piece") plantWithMouse(tl.type, p.x, p.y);
    }
    if (g.down && t === "path") paintPath(p.x, p.y);
    if (t !== "look") updateHover(p);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const v = pointFrom(e);
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (g.pinch) {
      // Wait until every finger has lifted before taking new input.
      if (pointers.current.size === 0) g.pinch = null;
      return;
    }
    const park = parkRef.current;
    const p = tileAt(v.vx, v.vy);
    const t = toolRef.current.kind;
    if (t === "look" && g.lookFrom) {
      if (!g.lookFrom.panning && park) {
        const sparkle = sparkleAtPoint(park, p.px, p.py, cell);
        const plot = sparkle === null ? plotAtPoint(park, p.px, p.py, cell) : null;
        if (sparkle === null && truckAtPoint(park, p.px, p.py, cell)) {
          openShop();
        } else if (sparkle !== null) {
          const got = collectSparkle(park, sparkle);
          sfx.unlock();
          if (got) refreshHud();
        } else if (plot) {
          askPlot(plot.cx, plot.cy);
        } else {
          const kid = kidAtPoint(park, p.px, p.py, cell);
          const piece = kid ? null : pieceAt(park, p.x, p.y);
          if (kid?.lost) {
            openLost(kid.id);
          } else if (piece && canUpgrade(piece.type)) {
            // Tapping equipment shows how it can be upgraded.
            sfx.tap();
            setSelectedKid(null);
            setSelectedPiece(piece.uid);
          } else {
            if (kid) sfx.tap();
            setSelectedKid(kid ? kid.id : null);
            setSelectedPiece(null);
          }
        }
      }
      g.lookFrom = null;
    }
    if (t === "land" && g.lookFrom) {
      if (!g.lookFrom.panning && park) {
        const sign = plotAtPoint(park, p.px, p.py, cell);
        const c = sign ?? chunkOf(p.x, p.y);
        if (canBuyPlot(park, c.cx, c.cy)) askPlot(c.cx, c.cy);
        else showToast("Pick a yellow plot right next to your park.");
      }
      g.lookFrom = null;
    }
    // Dragging a picked-up piece to a new tile drops it there.
    if (t === "move" && g.picked && g.down && (p.x !== g.picked.fromX || p.y !== g.picked.fromY)) {
      dropPicked(p.x, p.y);
      updateHover(p);
    }
    if (t === "remove" && g.boxFrom) finishBox(p);
    if (t === "piece" && g.touchPiece) {
      const tl = toolRef.current;
      if (!g.touchPiece.moved && tl.kind === "piece") {
        if (g.touchPiece.ghost) {
          // Tapping the plan again builds it (so a double tap builds right away).
          confirmPending();
        } else if (isMulti(tl.type) && pendingRef.current?.type === tl.type) {
          sfx.tap();
          planSpot(tl.type, p.x, p.y);
        } else {
          sfx.tap();
          setPending({ type: tl.type, spots: [anchorFor(tl.type, p.x, p.y)] });
        }
      }
      g.touchPiece = null;
    }
    if (t === "path" && g.pathMode !== null) {
      commitUndo(false);
      save();
    }
    if (g.mousePlant) {
      g.mousePlant = false;
      commitUndo();
      const tl = toolRef.current;
      if (tl.kind === "piece" && plantedRef.current.length) cheerMerge(tl.type, plantedRef.current);
      plantedRef.current = [];
      refreshHud();
      save();
    }
    g.down = false;
    g.pathMode = null;
  };

  const onPointerLeave = () => {
    const t = toolRef.current.kind;
    if (t === "piece" && pendingRef.current) return;
    if (t === "piece" || (t === "move" && !gesture.current.picked) || (t === "remove" && !gesture.current.boxFrom)) {
      overlayRef.current = { kind: "none" };
    }
  };

  // ── Kids ──
  const openCreator = (id: number | null = null) => {
    unlockAudio();
    const park = parkRef.current;
    const k = id !== null && park ? kidById(park, id) : null;
    const next: Draft = k
      ? { id: k.id, name: k.name, look: { ...k.look }, favorite: k.favorite }
      : { id: null, name: "", look: randomLook(), favorite: null };
    draftStart.current = JSON.stringify(next);
    setAskDiscard(false);
    setDraft(next);
  };

  /** Close the creator, but ask first if that would throw away changes. */
  const closeCreator = () => {
    if (draft && JSON.stringify(draft) !== draftStart.current) setAskDiscard(true);
    else setDraft(null);
  };

  const saveDraft = () => {
    const park = parkRef.current;
    if (!park || !draft) return;
    const name = draft.name.trim() || "Friend";
    if (draft.id !== null) {
      const k = kidById(park, draft.id);
      if (k) {
        k.name = name;
        k.look = draft.look;
        k.favorite = draft.favorite;
      }
    } else {
      const k = addKid(park, { name, look: draft.look, favorite: draft.favorite, own: true });
      park.kidsMade++;
      setSelectedKid(k.id);
      showToast(`Here comes ${name}!`);
    }
    setTool({ kind: "look" });
    setDraft(null);
    sfx.hello();
    save();
  };

  const sayGoodbye = (id: number) => {
    const park = parkRef.current;
    if (!park) return;
    sendHome(park, id);
    setDraft(null);
    setSelectedKid(null);
    save();
  };

  const toggleSound = () => {
    unlockAudio();
    const next = !muted;
    setMutedState(next);
    setMuted(next);
    mutedRef.current = next;
    save();
  };

  const park = parkRef.current;

  const closeSaves = () => {
    setSavesOpen(false);
    setPickedPoint(null);
  };

  /** Only offered on the start screen, so there is no game in progress to clean up. */
  const restorePoint = (point: SavePoint) => {
    save(); // so "undo" comes back to exactly this moment
    const restored = vault.restore(point.id);
    setPickedPoint(null);
    setPoints(vault.points());
    if (!restored?.park) return;
    const old = deserialize(restored.park);
    parkRef.current = old;
    nameRef.current = restored.name;
    setParkName(restored.name);
    setAway(null);
    setHud({ smiles: old.smiles, kids: old.kids.length, own: old.kids.filter((k) => k.own).length });
    save(); // keeps the sound setting as it is now
    setSaveNote({ kind: "restored", when: point.t });
    setSavesOpen(false);
  };

  // ── Start screen ──
  if (!started) {
    return (
      <GameShell game={game}>
        <StartScreen game={game} subtitle="Design your own playground, add kids, and watch them play!">
          {saveNote && (
            <div className="pg-save-note">
              <Banner
                tone={saveNote.kind === "restored" ? "good" : "soft"}
                icon={saveNote.kind === "broken" ? faTriangleExclamation : faClockRotateLeft}>
                {saveNoteText(saveNote)}
              </Banner>
            </div>
          )}
          <Panel label="How to play">
            <ol className="pg-how">
              <li>Pick a slide, swings or more from the tray and tap the grass to build.</li>
              <li>Add kids and choose how they look. Visitors will wander in too!</li>
              <li>Every time a kid plays you earn smiles. Spend them to unlock new things.</li>
            </ol>
          </Panel>
          {park && park.totalSmiles > 0 && (
            <StatPill icon={faFaceSmile} color="#f59e0b" label="Smiles">
              {park.smiles} smiles saved up
            </StatPill>
          )}
          <div className="dg-row">
            <KitButton
              size="lg"
              icon={faPlay}
              onClick={() => {
                unlockAudio();
                setStarted(true);
              }}>
              {park && park.totalPlays > 0 ? "Back to my playground" : "Open the playground"}
            </KitButton>
          </div>
          {points.length > 0 && (
            <div className="dg-row">
              <KitButton variant="neutral" size="sm" icon={faClockRotateLeft} onClick={() => setSavesOpen(true)}>
                Saved playgrounds
              </KitButton>
            </div>
          )}
        </StartScreen>

        <KitDialog game={game} open={savesOpen} onClose={closeSaves} icon={faClockRotateLeft} title="Saved playgrounds">
          <p className="dg-subtitle" style={{ margin: "0 auto" }}>
            The game keeps a few older copies of your playground on this device. Pick one to go back to it.
          </p>
          <ul className="pg-saves">
            {points.map((p) => {
              const picked = pickedPoint === p.id;
              return (
                <li className={cx("pg-save", picked && "is-picked")} key={p.id}>
                  <div className="pg-save-text">
                    <strong>{DAY.format(p.t)}</strong>
                    <span>{p.summary.name}</span>
                    <span>
                      {p.summary.smiles} smiles · {p.summary.pieces} {p.summary.pieces === 1 ? "thing" : "things"} built
                      {p.summary.kids > 0 && ` · ${p.summary.kids} ${p.summary.kids === 1 ? "kid" : "kids"}`}
                    </span>
                    <small>
                      {TIME.format(p.t)} · {POINT_LABEL[p.kind]}
                    </small>
                  </div>
                  {picked ? (
                    <div className="pg-save-actions">
                      <KitButton size="sm" onClick={() => restorePoint(p)}>
                        Yes, go back
                      </KitButton>
                      <KitButton size="sm" variant="neutral" onClick={() => setPickedPoint(null)}>
                        Cancel
                      </KitButton>
                    </div>
                  ) : (
                    <KitButton
                      size="sm"
                      variant="neutral"
                      aria-label={`Go back to the playground from ${WHEN.format(p.t)}`}
                      onClick={() => setPickedPoint(p.id)}>
                      Go back
                    </KitButton>
                  )}
                </li>
              );
            })}
          </ul>
          <span className="dg-caption" aria-live="polite">
            {pickedPoint
              ? "Your playground as it is now is kept here too, so you can undo this."
              : "Saved playgrounds stay on this device only."}
          </span>
          <div className="dg-row">
            <KitButton variant="neutral" onClick={closeSaves}>
              Close
            </KitButton>
          </div>
        </KitDialog>
      </GameShell>
    );
  }

  const sel = selectedKid !== null && park ? kidById(park, selectedKid) : null;
  const selPiece = !sel && selectedPiece !== null && park ? pieceByUid(park, selectedPiece) : null;
  const upcoming = park ? nextUnlock(park) : null;
  const stars = park ? parkStars(park) : 1;
  const score = park ? parkScore(park) : 0;
  const starAt = park ? nextStarAt(park) : null;
  const gift = park ? giftReady(park, new Date()) : false;
  const goals = park ? activeGoals(park) : [];
  const goalsReady = park ? readyGoals(park) : 0;

  return (
    <GameShell game={game}>
      <div className="pg-play" ref={playRef} style={{ height: playH || undefined }}>
        <div className="pg-hud">
          <StatPill icon={faFaceSmile} color="#f59e0b" label="Smiles">
            {hud.smiles}
          </StatPill>
          <StatPill icon={faChildren} color={game.colors.to} label="Kids in the park" bump={false}>
            {hud.kids}
          </StatPill>
          <button type="button" className="pg-starbtn" onClick={() => setGoalsOpen(true)} aria-label={`Park rating: ${stars} stars`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <FontAwesomeIcon key={i} icon={faStar} className={cx(i <= stars && "is-lit")} />
            ))}
          </button>
          <button type="button" className="pg-name" onClick={() => setRenaming(parkName)} aria-label="Rename your playground">
            <span>{parkName}</span>
            <FontAwesomeIcon icon={faPen} />
          </button>
          {gift && (
            <KitButton size="sm" icon={faGift} className="pg-gift" onClick={openGift}>
              <span className="pg-btn-label">Daily gift</span>
            </KitButton>
          )}
          {truckOpen && (
            <KitButton
              size="sm"
              icon={truckOpen === "balloon" ? faWandMagicSparkles : truckOpen === "mail" ? faEnvelope : faIceCream}
              className={cx("pg-truck-btn", truckOpen !== "icecream" && `is-${truckOpen}`)}
              onClick={openShop}>
              <span className="pg-btn-label">
                {truckOpen === "balloon" ? "Balloons!" : truckOpen === "mail" ? "Postcard!" : "Ice cream!"}
              </span>
            </KitButton>
          )}
          {lostName && (
            <KitButton size="sm" icon={faMagnifyingGlass} className="pg-lost-btn" onClick={() => openLost()}>
              <span className="pg-btn-label">Help {lostName}</span>
            </KitButton>
          )}
          {canTag && (
            <KitButton size="sm" variant="neutral" icon={faPersonRunning} className="pg-tag-btn" onClick={openTag}>
              <span className="pg-btn-label">Tag</span>
            </KitButton>
          )}
          <KitButton size="sm" variant="neutral" icon={faFlag} className="pg-goals-btn" onClick={() => setGoalsOpen(true)}>
            <span className="pg-btn-label">Goals</span>
            {goalsReady > 0 && <span className="pg-badge">{goalsReady}</span>}
          </KitButton>
          <KitButton size="sm" icon={faUserPlus} onClick={() => openCreator(null)}>
            <span className="pg-btn-label">Add a kid</span>
          </KitButton>
          <KitButton
            round
            variant="neutral"
            size="sm"
            icon={muted ? faVolumeXmark : faVolumeHigh}
            aria-label={muted ? "Turn sound on" : "Turn sound off"}
            onClick={toggleSound}
          />
        </div>

        <div className="pg-board-box" ref={boxRef}>
          <div className="pg-board" style={{ width: view.w || undefined, height: view.h || undefined }}>
            <canvas
              ref={canvasRef}
              className={cx("pg-canvas", `is-${tool.kind}`)}
              style={{ width: view.w, height: view.h }}
              role="img"
              aria-label={`${parkName}: ${hud.kids} kids playing`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onPointerLeave={onPointerLeave}
            />
            <div className="pg-zoom" role="group" aria-label="Zoom">
              <button type="button" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => zoomAt(zoom * 1.25)}>
                <FontAwesomeIcon icon={faMagnifyingGlassPlus} />
              </button>
              <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => zoomAt(zoom / 1.25)}>
                <FontAwesomeIcon icon={faMagnifyingGlassMinus} />
              </button>
              <button type="button" aria-label="Show my whole playground" onClick={() => focusPark()}>
                <FontAwesomeIcon icon={faExpand} />
              </button>
            </div>
            {toast ? (
              <div key={toast.id} className="pg-toast" role="status">
                {toast.text}
              </div>
            ) : (
              tool.kind !== "look" &&
              !pending && (
                <div className="pg-tip">
                  {tool.kind === "piece" && touchMode ? (isMulti(tool.type) ? TOUCH_PLANT_HINT : TOUCH_PIECE_HINT) : HINTS[tool.kind]}
                </div>
              )
            )}
            {pending &&
              park &&
              (() => {
                const d = PIECES[pending.type];
                const fits = pending.spots.filter((sp) => canPlace(park, pending.type, sp.x, sp.y)).length;
                const many = pending.spots.length > 1;
                const text = !fits
                  ? many
                    ? "Those spots are taken. Try open grass!"
                    : "That doesn't fit there. Drag it to an open spot!"
                  : many
                    ? `Build ${fits} ${plural(d.name).toLowerCase()}? Tap one again.`
                    : `Build the ${d.name} here? Tap it again.`;
                // Keep the bar out of the way: move it to the top when the plan is low on screen.
                const low = pending.spots.some((sp) => (sp.y + TOP + d.h) * cell - camRef.current.y > viewRef.current.h - 90);
                return (
                  <div className={cx("pg-confirm", low && "is-top")} role="group" aria-label="Build here?">
                    <span className="pg-confirm-text">{text}</span>
                    <KitButton variant="neutral" size="sm" icon={faXmark} onClick={() => setPending(null)}>
                      Cancel
                    </KitButton>
                    <KitButton size="sm" icon={faCheck} disabled={!fits || hud.smiles < d.build} onClick={confirmPending}>
                      Build · {fits * d.build || d.build} 😊
                    </KitButton>
                  </div>
                );
              })()}
            {selPiece && (
              <div className="pg-kidcard pg-piececard" key={`${selPiece.uid}-${selPiece.level}`}>
                <div className="pg-kidcard-portrait is-piece">
                  <PieceIcon type={selPiece.type} level={selPiece.level} size={64} />
                </div>
                <div className="pg-kidcard-body">
                  <strong>{levelName(selPiece.type, selPiece.level)}</strong>
                  <span className="pg-piece-stars" aria-label={`Level ${selPiece.level} of ${MAX_LEVEL}`}>
                    {Array.from({ length: MAX_LEVEL }, (_, i) => (
                      <FontAwesomeIcon key={i} icon={faStar} className={cx(i < selPiece.level && "is-lit")} />
                    ))}
                  </span>
                  <span className="pg-kidcard-doing">
                    {selPiece.level < MAX_LEVEL
                      ? `Next: ${levelName(selPiece.type, selPiece.level + 1)} (more smiles!)`
                      : "Fully upgraded! 🎉"}
                  </span>
                </div>
                <div className="pg-kidcard-actions">
                  {selPiece.level < MAX_LEVEL && (
                    <KitButton
                      size="sm"
                      icon={faArrowUp}
                      variant={hud.smiles >= upgradeCost(selPiece.type, selPiece.level) ? undefined : "neutral"}
                      onClick={() => upgradeSelected(selPiece.uid)}>
                      Upgrade · {upgradeCost(selPiece.type, selPiece.level)} 😊
                    </KitButton>
                  )}
                  <KitButton round size="sm" variant="neutral" icon={faXmark} aria-label="Close" onClick={() => setSelectedPiece(null)} />
                </div>
              </div>
            )}
            {sel && (
              <div className="pg-kidcard">
                <div className="pg-kidcard-portrait">
                  <KidPortrait look={sel.look} size={64} />
                </div>
                <div className="pg-kidcard-body">
                  <strong>{sel.name}</strong>
                  <span className="pg-kidcard-doing">{sel.doing}</span>
                  <span className="pg-energy" aria-label={`Energy ${Math.round(sel.energy * 100)}%`}>
                    <i style={{ width: `${Math.round(sel.energy * 100)}%` }} />
                  </span>
                  {sel.favorite && (
                    <span className="pg-kidcard-fav">
                      <FontAwesomeIcon icon={faHeart} /> Loves the {PIECES[sel.favorite].name.toLowerCase()}
                    </span>
                  )}
                </div>
                <div className="pg-kidcard-actions">
                  {sel.own && (
                    <KitButton size="sm" variant="neutral" icon={faPen} onClick={() => openCreator(sel.id)}>
                      Edit
                    </KitButton>
                  )}
                  <KitButton round size="sm" variant="neutral" icon={faXmark} aria-label="Close" onClick={() => setSelectedKid(null)} />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="pg-tools" role="toolbar" aria-label="Tools">
          <ToolButton icon={faHandPointer} label="Look" active={tool.kind === "look"} onClick={() => chooseTool({ kind: "look" })} />
          <ToolButton icon={faRoad} label="Paths" active={tool.kind === "path"} onClick={() => chooseTool({ kind: "path" })} />
          <ToolButton icon={faArrowsUpDownLeftRight} label="Move" active={tool.kind === "move"} onClick={() => chooseTool({ kind: "move" })} />
          <ToolButton icon={faTrashCan} label="Remove" active={tool.kind === "remove"} onClick={() => chooseTool({ kind: "remove" })} />
          <ToolButton icon={faMap} label="Land" active={tool.kind === "land"} onClick={() => chooseTool({ kind: "land" })} />
          <button type="button" className="pg-tool is-undo" disabled={!undoCount} onClick={undo} aria-label="Undo the last change">
            <FontAwesomeIcon icon={faRotateLeft} />
            <span>Undo</span>
          </button>
        </div>

        <div className="pg-tray-wrap">
        <button type="button" className={cx("pg-tray-arrow is-left", !tray.left && "is-hidden")} aria-label="See earlier things" tabIndex={tray.left ? 0 : -1} onClick={() => scrollTray(-1)}>
          <FontAwesomeIcon icon={faChevronLeft} />
        </button>
        <div className="pg-tray" role="listbox" aria-label="Things to build" ref={trayRef} onScroll={updateTrayArrows}>
          {PIECE_ORDER.map((type) => {
            const d = PIECES[type];
            const open = park ? isUnlocked(park, type) : d.cost === 0;
            const active = tool.kind === "piece" && tool.type === type;
            const affordable = !open && hud.smiles >= d.cost;
            const poor = open && hud.smiles < d.build;
            return (
              <button
                key={type}
                type="button"
                role="option"
                aria-selected={active}
                className={cx("pg-item", active && "is-on", !open && "is-locked", affordable && "is-ready", poor && "is-poor")}
                style={{ "--item": d.color } as CSSProperties}
                title={open ? `${d.blurb} Costs ${d.build} smiles to build.` : `${d.blurb} Unlock for ${d.cost} smiles, then ${d.build} each.`}
                onClick={() => tapPiece(type)}>
                <PieceIcon type={type} />
                <span className="pg-item-name">{d.name}</span>
                {open ? (
                  <span className="pg-item-price" aria-label={`Costs ${d.build} smiles`}>
                    <FontAwesomeIcon icon={faFaceSmile} /> {d.build}
                  </span>
                ) : (
                  <span className="pg-item-cost" aria-label={`Unlock for ${d.cost} smiles`}>
                    <FontAwesomeIcon icon={affordable ? faGift : faLock} /> {d.cost}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button type="button" className={cx("pg-tray-arrow is-right", !tray.right && "is-hidden")} aria-label="See more things" tabIndex={tray.right ? 0 : -1} onClick={() => scrollTray(1)}>
          <FontAwesomeIcon icon={faChevronRight} />
        </button>
        </div>
      </div>

      {/* ── Kid creator ── */}
      <KitDialog
        game={game}
        open={draft !== null}
        onClose={closeCreator}
        keepOpenOnOutsideClick
        icon={faUserPlus}
        title={draft?.id != null ? `Edit ${draft.name || "kid"}` : "Add a kid"}
        className="pg-creator">
        {draft && (
          <div className="pg-creator-body">
            <div className="pg-creator-preview">
              <KidPortrait look={draft.look} size={132} />
              <KitButton
                size="sm"
                variant="neutral"
                icon={faDice}
                onClick={() => {
                  sfx.tap();
                  setDraft({ ...draft, look: randomLook() });
                }}>
                Surprise me
              </KitButton>
            </div>
            <div className="pg-creator-fields">
              <TextField
                label="Name"
                size="small"
                value={draft.name}
                autoFocus
                slotProps={{ htmlInput: { maxLength: NAME_MAX } }}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveDraft();
                }}
              />
              <Swatches label="Skin" colors={SKIN_TONES} value={draft.look.skin} onChange={(skin) => setDraft({ ...draft, look: { ...draft.look, skin } })} />
              <div className="pg-field">
                <span className="pg-field-label">Hair</span>
                <ChoiceGroup<HairStyle>
                  label="Hair style"
                  options={HAIR_STYLES.map((h) => ({ value: h.id, label: h.label }))}
                  value={draft.look.hairStyle}
                  onChange={(hairStyle) => setDraft({ ...draft, look: { ...draft.look, hairStyle } })}
                />
              </div>
              <Swatches label="Hair color" colors={HAIR_COLORS} value={draft.look.hair} onChange={(hair) => setDraft({ ...draft, look: { ...draft.look, hair } })} />
              <Swatches label="Shirt" colors={SHIRT_COLORS} value={draft.look.shirt} onChange={(shirt) => setDraft({ ...draft, look: { ...draft.look, shirt } })} />
              <Swatches label="Pants" colors={PANTS_COLORS} value={draft.look.pants} onChange={(pants) => setDraft({ ...draft, look: { ...draft.look, pants } })} />
              <div className="pg-field">
                <span className="pg-field-label">Favorite thing</span>
                <div className="pg-favs">
                  {PIECE_ORDER.filter((t) => PIECES[t].kind === "play").map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={cx("pg-fav", draft.favorite === t && "is-on")}
                      aria-pressed={draft.favorite === t}
                      onClick={() => setDraft({ ...draft, favorite: draft.favorite === t ? null : t })}>
                      <PieceIcon type={t} size={30} />
                      {PIECES[t].name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
        {askDiscard ? (
          <div className="pg-creator-discard" role="alert" ref={(el) => el?.scrollIntoView({ block: "nearest", behavior: "smooth" })}>
            <p>
              Throw away {draft?.id != null ? "your changes" : draft?.name.trim() ? `${draft.name.trim()}` : "this kid"}?
            </p>
            <div className="dg-row">
              <KitButton variant="neutral" icon={faPen} onClick={() => setAskDiscard(false)}>
                Keep making
              </KitButton>
              <KitButton
                variant="danger"
                icon={faXmark}
                onClick={() => {
                  setAskDiscard(false);
                  setDraft(null);
                }}>
                Throw away
              </KitButton>
            </div>
          </div>
        ) : (
        <div className="dg-row pg-creator-actions">
          <KitButton variant="neutral" icon={faXmark} onClick={closeCreator}>
            Cancel
          </KitButton>
          {draft?.id != null && (
            <KitButton variant="danger" icon={faDoorOpen} onClick={() => sayGoodbye(draft.id!)}>
              Say goodbye
            </KitButton>
          )}
          <KitButton icon={faCheck} onClick={saveDraft}>
            {draft?.id != null ? "Save" : "Add to playground"}
          </KitButton>
        </div>
        )}
      </KitDialog>

      {/* ── Unlock ── */}
      <KitDialog
        game={game}
        open={unlockAsk !== null}
        onClose={() => setUnlockAsk(null)}
        icon={faGift}
        title={unlockAsk ? `Unlock the ${PIECES[unlockAsk].name}?` : ""}>
        {unlockAsk && (
          <>
            <div className="pg-unlock-art">
              <PieceIcon type={unlockAsk} size={110} />
            </div>
            <p className="pg-dialog-text">
              {PIECES[unlockAsk].blurb} Unlocking costs <strong>{PIECES[unlockAsk].cost} smiles</strong> (you have{" "}
              {hud.smiles}), then each one you build costs {PIECES[unlockAsk].build}.
            </p>
            <div className="dg-row">
              <KitButton variant="neutral" onClick={() => setUnlockAsk(null)}>
                Not yet
              </KitButton>
              <KitButton icon={faGift} onClick={confirmUnlock}>
                Unlock it!
              </KitButton>
            </div>
          </>
        )}
      </KitDialog>

      {/* ── Ice cream truck ── */}
      <ScoopShop
        game={game}
        open={shop?.kind === "icecream"}
        customers={shop?.kind === "icecream" ? shop.line : []}
        onServe={onShopServe}
        onClose={onShopClose}
      />
      <BalloonShop
        game={game}
        open={shop?.kind === "balloon"}
        customers={shop?.kind === "balloon" ? shop.line : []}
        onServe={onShopServe}
        onClose={onShopClose}
      />
      <PicturePuzzle
        game={game}
        open={puzzle !== null}
        image={puzzle?.image ?? null}
        size={puzzle?.size ?? puzzleLevel(0)}
        onSolved={onPuzzleSolved}
        onClose={onPuzzleClose}
      />
      <TagGame game={game} open={tag !== null} player={tag?.player ?? null} others={tag?.others ?? []} onFinish={onTagFinish} />
      <LostAndFound
        game={game}
        open={lost !== null}
        kid={lost?.kid ?? null}
        pairs={lost?.pairs ?? 4}
        onFound={onToysFound}
        onClose={() => setLost(null)}
      />

      {/* ── Goals & rating ── */}
      <KitDialog game={game} open={goalsOpen} onClose={() => setGoalsOpen(false)} icon={faFlag} title="Park goals" className="pg-goals">
        <div className="pg-rating">
          <div className="pg-rating-stars" aria-label={`${stars} stars`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <FontAwesomeIcon key={i} icon={faStar} className={cx(i <= stars && "is-lit")} />
            ))}
          </div>
          <p>
            {starAt === null
              ? "Five stars! Your playground is the best in town."
              : `Park score ${score} of ${starAt} for the next star. New kinds of play equipment count the most!`}
            {" "}Every star brings more visitors and +10% smiles.
          </p>
        </div>
        <ul className="pg-goal-list">
          {goals.map(({ goal, progress, ready }) => (
            <li key={goal.id} className={cx("pg-goal", ready && "is-ready")}>
              <div className="pg-goal-text">
                <strong>{goal.text}</strong>
                <span className="pg-goal-bar" aria-label={`${progress} of ${goal.target}`}>
                  <i style={{ width: `${(progress / goal.target) * 100}%` }} />
                </span>
                <span className="pg-goal-count">
                  {progress} / {goal.target}
                </span>
              </div>
              {ready ? (
                <KitButton size="sm" icon={faGift} onClick={() => claim(goal.id)}>
                  +{goal.reward}
                </KitButton>
              ) : (
                <span className="pg-goal-reward">
                  <FontAwesomeIcon icon={faFaceSmile} /> {goal.reward}
                </span>
              )}
            </li>
          ))}
          {!goals.length && <li className="pg-goal">You finished every goal. Amazing!</li>}
        </ul>
        {upcoming && park && (
          <p className="pg-dialog-text pg-small">
            Next to unlock: <strong>{PIECES[upcoming].name}</strong> for {PIECES[upcoming].cost} smiles. Up to {maxVisitors(park)} visitors can come right now.
          </p>
        )}
      </KitDialog>

      {/* ── Buy land ── */}
      <KitDialog game={game} open={plotAsk !== null} onClose={() => setPlotAsk(null)} icon={faMap} title="Buy this land?">
        {plotAsk && (
          <>
            <p className="pg-dialog-text">
              Make your playground bigger with a new 8 by 8 plot for <strong>{plotAsk.price} smiles</strong>. You have {hud.smiles}.
              Each plot after this one costs a little more.
            </p>
            <div className="dg-row">
              <KitButton variant="neutral" onClick={() => setPlotAsk(null)}>
                Not yet
              </KitButton>
              <KitButton icon={faMap} disabled={hud.smiles < plotAsk.price} onClick={confirmPlot}>
                Buy it!
              </KitButton>
            </div>
          </>
        )}
      </KitDialog>

      {/* ── Clear a box ── */}
      <KitDialog game={game} open={removeAsk !== null} onClose={cancelRemove} icon={faTrashCan} title="Clear this area?">
        {removeAsk && (
          <>
            <p className="pg-dialog-text">
              {[
                removeAsk.pieces ? `${removeAsk.pieces} thing${removeAsk.pieces === 1 ? "" : "s"}` : "",
                removeAsk.paths ? `${removeAsk.paths} path tile${removeAsk.paths === 1 ? "" : "s"}` : "",
              ]
                .filter(Boolean)
                .join(" and ")}{" "}
              will be taken away.
              {removeAsk.refund > 0 && (
                <>
                  {" "}
                  You'll get <strong>{removeAsk.refund} smiles</strong> back.
                </>
              )}
            </p>
            <div className="dg-row">
              <KitButton variant="neutral" onClick={cancelRemove}>
                Keep them
              </KitButton>
              <KitButton variant="danger" icon={faTrashCan} onClick={confirmRemove}>
                Clear it
              </KitButton>
            </div>
          </>
        )}
      </KitDialog>

      {/* ── Welcome back ── */}
      <KitDialog game={game} open={away !== null} onClose={() => setAway(null)} icon={faFaceSmile} title="Welcome back!">
        {away && (
          <>
            <p className="pg-dialog-text">
              Kids kept playing while you were away
              {away.hours >= 1 ? ` (${Math.round(away.hours)} hour${Math.round(away.hours) === 1 ? "" : "s"})` : ""}. You
              earned <strong>{away.smiles} smiles</strong>!
            </p>
            <div className="dg-row">
              <KitButton icon={faCheck} onClick={() => setAway(null)}>
                Yay!
              </KitButton>
            </div>
          </>
        )}
      </KitDialog>

      {/* ── Rename ── */}
      <KitDialog game={game} open={renaming !== null} onClose={() => setRenaming(null)} icon={faPen} title="Name your playground">
        {renaming !== null && (
          <>
            <TextField
              label="Playground name"
              size="small"
              value={renaming}
              autoFocus
              fullWidth
              slotProps={{ htmlInput: { maxLength: 24 } }}
              onChange={(e) => setRenaming(e.target.value)}
            />
            <div className="dg-row" style={{ marginTop: 16 }}>
              <KitButton
                icon={faCheck}
                onClick={() => {
                  const n = renaming.trim() || DEFAULT_NAME;
                  setParkName(n);
                  nameRef.current = n;
                  setRenaming(null);
                  save();
                }}>
                Save
              </KitButton>
            </div>
          </>
        )}
      </KitDialog>
    </GameShell>
  );
}
