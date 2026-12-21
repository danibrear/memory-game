import { faCheck, faDoorOpen, faRotateLeft, faWandMagicSparkles } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { KitButton, KitDialog } from "~/components/game/GameKit";
import type { Game } from "~/gameCatalog";
import { sfx } from "./audio";
import {
  BALLOON_COLORS,
  BALLOON_HEX,
  BALLOON_SHAPES,
  MAX_BALLOONS,
  addBalloon,
  balloonHint,
  balloonReward,
  bunchMatches,
  makeBunch,
  type Balloon,
  type BalloonShape,
} from "./balloons";
import { ShopCustomer, cx, type Customer } from "./ShopFrame";

// ─── Balloon art (SVG) ────────────────────────────────────────────────────────

function balloonPath(shape: BalloonShape, x: number, y: number, r: number) {
  if (shape === "heart") {
    return `M${x} ${y + r} C${x - r * 1.6} ${y - r * 0.1} ${x - r * 0.7} ${y - r * 1.3} ${x} ${y - r * 0.45} C${x + r * 0.7} ${y - r * 1.3} ${x + r * 1.6} ${y - r * 0.1} ${x} ${y + r} Z`;
  }
  if (shape === "star") {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.5 : r * 1.12;
      pts.push(`${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)}`);
    }
    return `M${pts.join(" L")} Z`;
  }
  return `M${x} ${y - r} a${r * 0.85} ${r} 0 1 1 -0.01 0 Z`;
}

function OneBalloon({ b, x, y, r, drop }: { b: Balloon; x: number; y: number; r: number; drop?: boolean }) {
  const hex = BALLOON_HEX[b.color];
  return (
    <g className={cx(drop && "pg-balloon-pop")}>
      <path d={balloonPath(b.shape, x, y, r)} fill={hex} stroke="#2a1d3a" strokeWidth="2.6" strokeLinejoin="round" />
      <ellipse cx={x - r * 0.32} cy={y - r * 0.35} rx={r * 0.2} ry={r * 0.13} fill="#fff" opacity="0.6" />
      <path d={`M${x - 3} ${y + r + 4} L${x} ${y + r} L${x + 3} ${y + r + 4} Z`} fill={hex} stroke="#2a1d3a" strokeWidth="1.4" />
    </g>
  );
}

/** A bunch of balloons tied together at the bottom. */
export function BunchArt({ bunch, size, label, animate }: { bunch: Balloon[]; size: number; label: string; animate?: boolean }) {
  const n = bunch.length;
  const knot = { x: 50, y: 132 };
  // Fan the balloons out in an arc above the knot.
  const spots = bunch.map((_, i) => {
    const a = n === 1 ? -Math.PI / 2 : -Math.PI / 2 + (i - (n - 1) / 2) * (n > 3 ? 0.42 : 0.55);
    const len = 78 + (i % 2) * 10;
    return { x: knot.x + Math.cos(a) * len * 0.75, y: knot.y + Math.sin(a) * len };
  });
  return (
    <svg viewBox="0 0 100 150" width={size * 0.67} height={size} role="img" aria-label={label} className="pg-cone">
      {!n && <path d={balloonPath("round", 50, 52, 20)} fill="none" stroke="#bae6fd" strokeWidth="3" strokeDasharray="6 6" />}
      {spots.map((p, i) => (
        <path
          key={`s${i}`}
          d={`M${knot.x} ${knot.y} Q${(knot.x + p.x) / 2 + 6} ${(knot.y + p.y) / 2 + 10} ${p.x} ${p.y + 20}`}
          stroke="#2a1d3a"
          strokeWidth="1.4"
          fill="none"
          opacity="0.7"
        />
      ))}
      {bunch.map((b, i) => (
        <OneBalloon key={`${i}-${b.color}-${b.shape}`} b={b} x={spots[i].x} y={spots[i].y} r={18} drop={animate} />
      ))}
      {n > 0 && <path d={`M${knot.x - 7} ${knot.y + 8} q7 -12 14 0`} stroke="#ec4899" strokeWidth="3" fill="none" strokeLinecap="round" />}
    </svg>
  );
}

const describe = (bunch: Balloon[]) =>
  bunch.length ? bunch.map((b) => `${b.color} ${b.shape === "round" ? "balloon" : b.shape}`).join(", ") : "No balloons yet";

// ─── The cart ─────────────────────────────────────────────────────────────────

type Phase = "order" | "happy" | "done";

export function BalloonShop({
  game,
  open,
  customers,
  onServe,
  onClose,
}: {
  game: Game;
  open: boolean;
  customers: Customer[];
  /** color: the hex of the balloon the kid will carry around. */
  onServe: (id: number, smiles: number, color: string) => void;
  onClose: (finished: boolean) => void;
}) {
  const [line, setLine] = useState<Customer[]>([]);
  const [n, setN] = useState(0);
  const [bunch, setBunch] = useState<Balloon[]>([]);
  const [shape, setShape] = useState<BalloonShape>("round");
  const [misses, setMisses] = useState(0);
  const [streak, setStreak] = useState(0);
  const [served, setServed] = useState(0);
  const [earned, setEarned] = useState(0);
  const [phase, setPhase] = useState<Phase>("order");
  const [say, setSay] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [lastGain, setLastGain] = useState(0);
  const timer = useRef<number>(0);

  useEffect(() => {
    if (!open) return;
    setLine(customers);
    setN(0);
    setBunch([]);
    setShape("round");
    setMisses(0);
    setStreak(0);
    setServed(0);
    setEarned(0);
    setPhase(customers.length ? "order" : "done");
    setSay(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const orders = useMemo(() => line.map((_, i) => makeBunch(i)), [line]);
  const want = orders[n];
  const kid = line[n];
  // Shapes show up once someone asks for them, so the first orders stay simple.
  const shapesSeen = useMemo(() => {
    const seen = new Set<BalloonShape>(["round"]);
    for (const o of orders.slice(0, n + 1)) for (const b of o) seen.add(b.shape);
    return BALLOON_SHAPES.filter((s) => seen.has(s.id));
  }, [orders, n]);

  const add = (color: Balloon["color"]) => {
    if (phase !== "order" || bunch.length >= MAX_BALLOONS) return sfx.nope();
    sfx.balloon();
    setBunch((b) => addBalloon(b, { color, shape }));
    setSay(null);
  };
  const back = () => {
    if (phase !== "order" || !bunch.length) return;
    sfx.pop();
    setBunch((b) => b.slice(0, -1));
  };

  const serve = () => {
    if (phase !== "order" || !want || !kid) return;
    if (!bunchMatches(want, bunch)) {
      sfx.nope();
      setMisses((m) => m + 1);
      setStreak(0);
      setShake((x) => x + 1);
      setSay(balloonHint(want, bunch));
      return;
    }
    const firstTry = misses === 0;
    const gain = balloonReward(want, firstTry, streak);
    sfx.serve();
    onServe(kid.id, gain, BALLOON_HEX[want[0].color]);
    setServed((x) => x + 1);
    setEarned((x) => x + gain);
    setStreak((x) => (firstTry ? x + 1 : 0));
    setLastGain(gain);
    setPhase("happy");
    setSay(["Wheee! Thank you!", "It's so pretty!", "I love it!", "Look how high it floats!"][n % 4]);
    timer.current = window.setTimeout(() => {
      if (n + 1 >= line.length) {
        sfx.unlock();
        setPhase("done");
        return;
      }
      setN(n + 1);
      setBunch([]);
      setShape("round");
      setMisses(0);
      setSay(null);
      setPhase("order");
    }, 1300);
  };

  const close = () => {
    window.clearTimeout(timer.current);
    onClose(phase === "done");
  };

  return (
    <KitDialog game={game} open={open} onClose={close} icon={faWandMagicSparkles} title="Balloon Bunch" className="pg-shop is-balloon" keepOpenOnOutsideClick>
      {phase === "done" ? (
        <div className="pg-shop-done">
          <BunchArt
            bunch={[
              { color: "red", shape: "heart" },
              { color: "yellow", shape: "star" },
              { color: "blue", shape: "round" },
              { color: "green", shape: "round" },
            ]}
            size={160}
            label="A big bunch of balloons"
          />
          <p className="pg-dialog-text">
            {served
              ? `You made balloons for ${served} kid${served === 1 ? "" : "s"} and earned ${earned} smiles! Look for them floating around the park.`
              : "Nobody's in line right now. Come back next time the balloon cart visits!"}
          </p>
          <KitButton icon={faCheck} onClick={close}>
            All done
          </KitButton>
        </div>
      ) : (
        kid &&
        want && (
          <div className="pg-shop-body">
            <ShopCustomer
              line={line}
              n={n}
              happy={phase === "happy"}
              gain={phase === "happy" ? lastGain : null}
              order={<BunchArt bunch={want} size={112} label={`${kid.name} wants: ${describe(want)}`} />}
              say={say ?? (want.length === 1 ? "Can I have this balloon, please?" : "Can I have these balloons, please?")}
            />

            <div className="pg-shop-work">
              <div className={cx("pg-shop-counter is-sky", shake > 0 && `is-shake-${shake % 2}`)}>
                <BunchArt bunch={bunch} size={190} label={`Your bunch: ${describe(bunch)}`} animate />
              </div>
              <div className="pg-shop-controls">
                {shapesSeen.length > 1 && (
                  <div className="pg-shop-shapes" role="radiogroup" aria-label="Balloon shape">
                    {shapesSeen.map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        role="radio"
                        aria-checked={shape === sh.id}
                        className={cx("pg-shop-flavor is-shape", shape === sh.id && "is-on")}
                        onClick={() => {
                          sfx.tap();
                          setShape(sh.id);
                        }}>
                        <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden>
                          <path d={balloonPath(sh.id, 20, 19, 12)} fill={shape === sh.id ? "#f9a8d4" : "#e5e7eb"} stroke="#2a1d3a" strokeWidth="2" />
                        </svg>
                        <span>{sh.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="pg-shop-flavors" role="group" aria-label="Balloon colors">
                  {BALLOON_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="pg-shop-flavor"
                      disabled={phase !== "order" || bunch.length >= MAX_BALLOONS}
                      onClick={() => add(c.id)}>
                      <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden>
                        <path d={balloonPath(shape, 20, 18, 13)} fill={c.hex} stroke="#2a1d3a" strokeWidth="2.2" />
                      </svg>
                      <span>{c.name}</span>
                    </button>
                  ))}
                </div>
                <div className="pg-shop-actions">
                  <KitButton variant="neutral" icon={faDoorOpen} onClick={close}>
                    Close cart
                  </KitButton>
                  <KitButton variant="neutral" icon={faRotateLeft} disabled={phase !== "order" || !bunch.length} onClick={back}>
                    Undo
                  </KitButton>
                  <KitButton size="lg" icon={faWandMagicSparkles} disabled={phase !== "order" || !bunch.length} onClick={serve}>
                    Tie it!
                  </KitButton>
                </div>
              </div>
            </div>
          </div>
        )
      )}
    </KitDialog>
  );
}
