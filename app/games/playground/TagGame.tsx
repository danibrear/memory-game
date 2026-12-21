import { faCheck, faDoorOpen, faPersonRunning } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { KitButton, KitDialog } from "~/components/game/GameKit";
import type { Game } from "~/gameCatalog";
import { sfx } from "./audio";
import { drawKidFigure } from "./render";
import {
  FIELD_H,
  FIELD_W,
  newTag,
  runner,
  stepTag,
  TAG_MAX_SMILES,
  towardPoint,
  type TagPlayer,
  type TagState,
} from "./tag";

type Ctx = CanvasRenderingContext2D;

const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
};

function drawField(ctx: Ctx, u: number) {
  for (let y = 0; y < FIELD_H; y++)
    for (let x = 0; x < FIELD_W; x++) {
      ctx.fillStyle = (x + y) % 2 ? "#86d36b" : "#7cc962";
      ctx.fillRect(x * u, y * u, u + 1, u + 1);
    }
  // A few flower patches so the grass doesn't look empty (just decoration).
  const flowers: [number, number, string][] = [
    [3.2, 1.6, "#f472b6"],
    [12.6, 8.2, "#facc15"],
    [7.4, 8.6, "#ffffff"],
    [13.4, 1.4, "#c084fc"],
    [1.6, 8.4, "#facc15"],
  ];
  for (const [fx, fy, c] of flowers)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc((fx + Math.cos(a) * 0.32) * u, (fy + Math.sin(a) * 0.22) * u, u * 0.09, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    }
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = Math.max(2, u * 0.08);
  ctx.setLineDash([u * 0.3, u * 0.22]);
  ctx.strokeRect(u * 0.2, u * 0.2, (FIELD_W - 0.4) * u, (FIELD_H - 0.4) * u);
  ctx.setLineDash([]);
}

function label(ctx: Ctx, text: string, x: number, y: number, u: number, bg: string, fg: string) {
  ctx.font = `700 ${Math.round(u * 0.36)}px "Fredoka", system-ui, sans-serif`;
  const w = ctx.measureText(text).width + u * 0.36;
  const h = u * 0.5;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 1);
}

function drawGame(ctx: Ctx, s: TagState, u: number, t: number, target: { x: number; y: number } | null) {
  drawField(ctx, u);
  if (target) {
    ctx.beginPath();
    ctx.ellipse(target.x * u, target.y * u, u * 0.32, u * 0.2, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = Math.max(2, u * 0.07);
    ctx.stroke();
  }
  const order = [...s.runners].sort((a, b) => a.y - b.y);
  for (const r of order) {
    const isIt = r.id === s.it;
    const px = r.x * u;
    const py = r.y * u + u * 0.3;
    // Ring under their feet: orange for "it", yellow for you.
    if (isIt || r.player) {
      ctx.beginPath();
      ctx.ellipse(px, py, u * 0.6, u * 0.26, 0, 0, Math.PI * 2);
      ctx.fillStyle = isIt ? "rgba(249,115,22,0.55)" : "rgba(250,204,21,0.55)";
      ctx.fill();
      ctx.lineWidth = Math.max(2, u * 0.06);
      ctx.strokeStyle = isIt ? "#ea580c" : "#ca8a04";
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(px, py, u * 0.34, u * 0.12, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(30,41,59,0.18)";
      ctx.fill();
    }
    const moving = Math.hypot(r.vx, r.vy) > 0.3;
    const cheering = isIt && s.itPause > 0;
    drawKidFigure(ctx, r.look, px, py, u * 1.6, cheering ? "wave" : moving ? "walk" : "stand", r.facing, r.anim, t);
    const top = py - u * 2.1;
    if (isIt) {
      const count = Math.ceil(s.itPause / 500);
      label(ctx, s.itPause > 0 ? `${r.player ? "You're it" : "It"} · ${count}` : r.player ? "You're it!" : "It!", px, top, u, "#ea580c", "#ffffff");
    } else if (r.player) {
      label(ctx, "You", px, top, u, "#facc15", "#1e293b");
    } else {
      label(ctx, r.name, px, top, u * 0.85, "rgba(255,255,255,0.85)", "#1e293b");
    }
  }
}

/**
 * Tag on the grass with kids from her park. Arrow keys or WASD to run, or tap
 * / hold anywhere on the field to run there. No timer and no losing: being
 * caught just makes you "it".
 */
export function TagGame({
  game,
  open,
  player,
  others,
  onFinish,
}: {
  game: Game;
  open: boolean;
  player: TagPlayer | null;
  others: TagPlayer[];
  onFinish: (smiles: number) => void;
}) {
  // A state ref, so the loop starts once the dialog has actually put the canvas on screen.
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const stateRef = useRef<TagState | null>(null);
  const keys = useRef(new Set<string>());
  const target = useRef<{ x: number; y: number } | null>(null);
  const pointer = useRef<number | null>(null);
  const [width, setWidth] = useState(640);
  const [say, setSay] = useState("");
  const [score, setScore] = useState({ tags: 0, smiles: 0 });
  const [done, setDone] = useState<number | null>(null);
  const height = Math.round((width * FIELD_H) / FIELD_W);

  useEffect(() => {
    if (!open || !player) return;
    const s = newTag(player, others);
    stateRef.current = s;
    keys.current.clear();
    target.current = null;
    setDone(null);
    setScore({ tags: 0, smiles: 0 });
    const touch = window.matchMedia("(pointer: coarse)").matches;
    setSay(
      `${runner(s, s.it).name} is it! Run away! ${touch ? "Touch where you want to run." : "Use the arrow keys, or click where you want to run."}`,
    );
    setWidth(Math.max(280, Math.min(700, window.innerWidth - 72, ((window.innerHeight - 400) * FIELD_W) / FIELD_H)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keyboard: arrows / WASD while the game is up.
  useEffect(() => {
    if (!open || done !== null) return;
    const down = (e: KeyboardEvent) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (!KEYS[k]) return;
      e.preventDefault();
      keys.current.add(k);
      target.current = null;
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [open, done]);

  // The game loop.
  useEffect(() => {
    if (!open || done !== null) return;
    const c = canvas;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const ctx = c.getContext("2d")!;
    const u = width / FIELD_W;
    let raf = 0;
    let last = performance.now();
    let lastSmiles = -1;
    let lastTags = -1;
    const tick = (now: number) => {
      const s = stateRef.current;
      if (!s) return;
      const dt = now - last;
      last = now;
      let input: { dx: number; dy: number } | null = null;
      if (keys.current.size) {
        let dx = 0;
        let dy = 0;
        for (const k of keys.current) {
          dx += KEYS[k][0];
          dy += KEYS[k][1];
        }
        input = { dx, dy };
      } else if (target.current) {
        input = towardPoint(s, target.current.x, target.current.y);
        if (!input.dx && !input.dy && pointer.current === null) target.current = null;
      }
      for (const e of stepTag(s, dt, input)) {
        if (e.kind === "caught") {
          sfx.caught();
          setSay(`Tag, you're it! ${runner(s, e.by).name} got you. Now go tag someone!`);
        } else if (e.kind === "tagged") {
          sfx.tag();
          setSay(`You tagged ${runner(s, e.who).name}! Now ${runner(s, e.who).name} is it. Run!`);
        } else if (e.kind === "npc") {
          sfx.tap();
          setSay(`${runner(s, e.by).name} tagged ${runner(s, e.who).name}! Watch out for ${runner(s, e.who).name}!`);
        }
      }
      if (s.smiles !== lastSmiles || s.tags !== lastTags) {
        lastSmiles = s.smiles;
        lastTags = s.tags;
        setScore({ tags: s.tags, smiles: s.smiles });
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawGame(ctx, s, u, now, target.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, done, width, height, canvas]);

  const toField = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * FIELD_W, y: ((e.clientY - r.top) / r.height) * FIELD_H };
  };
  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = e.pointerId;
    target.current = toField(e);
  };
  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointer.current === e.pointerId) target.current = toField(e);
  };
  const onUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointer.current === e.pointerId) pointer.current = null;
  };

  const finish = () => {
    const gain = stateRef.current?.smiles ?? 0;
    setDone(gain);
    if (gain > 0) sfx.unlock();
  };
  const close = () => {
    const gain = done ?? stateRef.current?.smiles ?? 0;
    stateRef.current = null;
    onFinish(gain);
  };

  return (
    <KitDialog game={game} open={open} onClose={close} icon={faPersonRunning} title="Tag!" className="pg-shop is-tag" keepOpenOnOutsideClick>
      {done !== null ? (
        <div className="pg-shop-done">
          <p className="pg-dialog-text">
            {score.tags > 0
              ? `What a game! You tagged ${score.tags} ${score.tags === 1 ? "kid" : "kids"}.`
              : "What a fun game of tag!"}{" "}
            {done > 0 ? `+${done} smiles` : ""}
          </p>
          <KitButton icon={faCheck} onClick={close}>
            Yay!
          </KitButton>
        </div>
      ) : (
        <div className="pg-shop-body pg-tag">
          <p className="pg-puzzle-say pg-tag-say" aria-live="polite">
            {say}
          </p>
          <canvas
            ref={setCanvas}
            className="pg-tag-field"
            style={{ width, height }}
            aria-label="Tag field. Use the arrow keys, or tap where you want to run."
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
          <div className="pg-shop-actions">
            <KitButton variant="neutral" icon={faDoorOpen} onClick={finish}>
              All done
            </KitButton>
            <span className="pg-shop-count">
              {score.tags} tagged · +{score.smiles}
              {score.smiles >= TAG_MAX_SMILES ? " (max)" : ""} 😊
            </span>
          </div>
        </div>
      )}
    </KitDialog>
  );
}
