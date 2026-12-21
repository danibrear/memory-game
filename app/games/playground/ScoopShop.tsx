import { faCheck, faDoorOpen, faIceCream, faRotateLeft } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useMemo, useRef, useState } from "react";
import { KitButton, KitDialog } from "~/components/game/GameKit";
import type { Game } from "~/gameCatalog";
import { sfx } from "./audio";
import type { KidLook } from "./config";
import { KidPortrait } from "./KidPortrait";
import {
  FLAVOR,
  FLAVORS,
  MAX_SCOOPS,
  TOPPINGS,
  addScoop,
  emptyCone,
  hint,
  makeOrder,
  matches,
  reward,
  setTopping,
  undo,
  type Cone,
  type ToppingId,
} from "./scoops";

export interface Customer {
  /** The kid's id in the park, or a negative number for a passer-by. */
  id: number;
  name: string;
  look: KidLook;
}

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ─── Cone art (SVG) ───────────────────────────────────────────────────────────

const SPRINKLE_COLORS = ["#ef4444", "#3b82f6", "#facc15", "#22c55e", "#a855f7", "#ffffff"];
const SPRINKLES = [
  [-12, -14, 20],
  [-2, -19, -35],
  [9, -15, 60],
  [14, -6, -10],
  [-15, -4, 80],
  [3, -9, 15],
  [-7, -9, -60],
] as const;

/** A cone with scoops stacked bottom to top. `ghost` draws an empty outline. */
export function ConeArt({ cone, size, label, animate = false }: { cone: Cone; size: number; label: string; animate?: boolean }) {
  const top = 78 - (cone.scoops.length - 1) * 24;
  return (
    <svg
      viewBox="0 0 100 150"
      width={size * 0.67}
      height={size}
      role="img"
      aria-label={label}
      className="pg-cone">
      {/* Waffle cone */}
      <path d="M28 84 L72 84 L50 146 Z" fill="#f3b562" stroke="#2a1d3a" strokeWidth="3" strokeLinejoin="round" />
      <path
        d="M36 96 L62 120 M44 90 L66 110 M33 106 L56 132 M64 96 L38 120 M56 90 L34 110 M67 106 L44 132"
        stroke="#c98431"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {!cone.scoops.length && (
        <circle cx="50" cy="66" r="21" fill="none" stroke="#c4b5fd" strokeWidth="3" strokeDasharray="6 6" />
      )}
      {cone.scoops.map((f, i) => {
        const fl = FLAVOR[f];
        const y = 78 - i * 24;
        return (
          <g key={`${i}-${f}`} className={cx(animate && "pg-scoop-drop")}>
            <circle cx="50" cy={y - 6} r="23" fill={fl.color} stroke="#2a1d3a" strokeWidth="3" />
            {/* Drippy edge where it sits */}
            <path
              d={`M27 ${y - 2} q5 9 10 2 q5 8 9 0 q6 9 10 0 q5 8 9 0 q4 7 8 -2`}
              fill={fl.color}
              stroke="#2a1d3a"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <ellipse cx="41" cy={y - 16} rx="7" ry="4" fill="#ffffff" opacity="0.55" />
            {fl.chips &&
              [
                [-9, -2],
                [6, -12],
                [10, 2],
                [-3, -16],
              ].map(([dx, dy], j) => <circle key={j} cx={50 + dx} cy={y + dy - 4} r="2.6" fill={fl.chips} />)}
          </g>
        );
      })}
      {cone.scoops.length > 0 && cone.topping === "sprinkles" && (
        <g className={cx(animate && "pg-scoop-drop")}>
          {SPRINKLES.map(([dx, dy, rot], j) => (
            <rect
              key={j}
              x={50 + dx - 3.5}
              y={top + dy - 4}
              width="7"
              height="2.6"
              rx="1.3"
              fill={SPRINKLE_COLORS[j % SPRINKLE_COLORS.length]}
              stroke="#2a1d3a"
              strokeWidth="0.6"
              transform={`rotate(${rot} ${50 + dx} ${top + dy - 3})`}
            />
          ))}
        </g>
      )}
      {cone.scoops.length > 0 && cone.topping === "cherry" && (
        <g className={cx(animate && "pg-scoop-drop")}>
          <path d={`M51 ${top - 36} q4 -9 11 -11`} stroke="#166534" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <circle cx="50" cy={top - 30} r="7.5" fill="#ef4444" stroke="#2a1d3a" strokeWidth="2.6" />
          <circle cx="47.5" cy={top - 32.5} r="2" fill="#ffffff" opacity="0.7" />
        </g>
      )}
    </svg>
  );
}

function ScoopDot({ color, chips }: { color: string; chips?: string }) {
  return (
    <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden>
      <circle cx="20" cy="21" r="15" fill={color} stroke="#2a1d3a" strokeWidth="2.5" />
      <ellipse cx="14" cy="14" rx="5" ry="3" fill="#fff" opacity="0.55" />
      {chips && [[-5, 3], [5, -3], [6, 6]].map(([dx, dy], i) => <circle key={i} cx={20 + dx} cy={21 + dy} r="1.8" fill={chips} />)}
    </svg>
  );
}

function ToppingIcon({ id }: { id: Exclude<ToppingId, "none"> }) {
  return (
    <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden>
      {id === "cherry" ? (
        <>
          <path d="M21 14 q3 -7 9 -9" stroke="#166534" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <circle cx="20" cy="23" r="10" fill="#ef4444" stroke="#2a1d3a" strokeWidth="2.4" />
          <circle cx="16.5" cy="19.5" r="2.6" fill="#fff" opacity="0.7" />
        </>
      ) : (
        SPRINKLES.map(([dx, dy, rot], j) => (
          <rect
            key={j}
            x={20 + dx - 4}
            y={28 + dy - 2}
            width="8"
            height="3"
            rx="1.5"
            fill={SPRINKLE_COLORS[j % SPRINKLE_COLORS.length]}
            stroke="#2a1d3a"
            strokeWidth="0.7"
            transform={`rotate(${rot} ${20 + dx} ${28 + dy})`}
          />
        ))
      )}
    </svg>
  );
}

const describe = (c: Cone) =>
  c.scoops.length
    ? `${c.scoops.map((f) => FLAVOR[f].name).join(", then ")}${c.topping === "none" ? "" : ` with ${c.topping === "cherry" ? "a cherry" : "sprinkles"}`}`
    : "An empty cone";

// ─── The shop ─────────────────────────────────────────────────────────────────

type Phase = "order" | "happy" | "done";

export function ScoopShop({
  game,
  open,
  customers,
  onServe,
  onClose,
}: {
  game: Game;
  open: boolean;
  /** Kids in line, first in line first. Captured when the shop opens. */
  customers: Customer[];
  onServe: (id: number, smiles: number) => void;
  /** finished: everyone in line got served. */
  onClose: (finished: boolean) => void;
}) {
  const [line, setLine] = useState<Customer[]>([]);
  const [n, setN] = useState(0);
  const [cone, setCone] = useState<Cone>(emptyCone);
  const [misses, setMisses] = useState(0);
  const [streak, setStreak] = useState(0);
  const [served, setServed] = useState(0);
  const [earned, setEarned] = useState(0);
  const [phase, setPhase] = useState<Phase>("order");
  const [say, setSay] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [lastGain, setLastGain] = useState(0);
  const timer = useRef<number>(0);

  // A fresh line every time the truck window opens.
  useEffect(() => {
    if (!open) return;
    setLine(customers);
    setN(0);
    setCone(emptyCone());
    setMisses(0);
    setStreak(0);
    setServed(0);
    setEarned(0);
    setPhase(customers.length ? "order" : "done");
    setSay(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Orders are fixed per spot in line, so re-renders don't change them.
  const orders = useMemo(() => line.map((_, i) => makeOrder(i)), [line]);
  const order = orders[n];
  const kid = line[n];

  const add = (f: (typeof FLAVORS)[number]["id"]) => {
    if (phase !== "order" || cone.scoops.length >= MAX_SCOOPS) return sfx.nope();
    sfx.scoop();
    setCone((c) => addScoop(c, f));
    setSay(null);
  };
  const top = (t: Exclude<ToppingId, "none">) => {
    if (phase !== "order") return;
    if (!cone.scoops.length) {
      sfx.nope();
      setSay("Scoops first, then the topping!");
      return;
    }
    sfx.tap();
    setCone((c) => setTopping(c, t));
    setSay(null);
  };
  const back = () => {
    if (phase !== "order") return;
    sfx.tap();
    setCone((c) => undo(c));
  };

  const serve = () => {
    if (phase !== "order" || !order || !kid) return;
    if (!matches(order, cone)) {
      sfx.nope();
      setMisses((m) => m + 1);
      setStreak(0);
      setShake((x) => x + 1);
      setSay(hint(order, cone));
      return;
    }
    const firstTry = misses === 0;
    const gain = reward(order, firstTry, streak);
    sfx.serve();
    onServe(kid.id, gain);
    setServed((x) => x + 1);
    setEarned((x) => x + gain);
    setStreak((x) => (firstTry ? x + 1 : 0));
    setLastGain(gain);
    setPhase("happy");
    setSay(firstTry && streak >= 2 ? "Wow, you're the best scooper!" : ["Yum! Thank you!", "Yummy!", "My favorite!", "Thank you so much!"][n % 4]);
    timer.current = window.setTimeout(() => {
      if (n + 1 >= line.length) {
        sfx.unlock();
        setPhase("done");
        return;
      }
      setN(n + 1);
      setCone(emptyCone());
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
    <KitDialog game={game} open={open} onClose={close} icon={faIceCream} title="Scoop Shop" className="pg-shop">
      {phase === "done" ? (
        <div className="pg-shop-done">
          <ConeArt cone={{ scoops: ["strawberry", "vanilla", "mint"], topping: "cherry" }} size={150} label="A big celebration cone" />
          <p className="pg-dialog-text">
            {served
              ? `You made ice cream for ${served} kid${served === 1 ? "" : "s"} and earned ${earned} smiles!`
              : "Nobody's in line right now. Come back next time the truck visits!"}
          </p>
          <KitButton icon={faCheck} onClick={close}>
            All done
          </KitButton>
        </div>
      ) : (
        kid &&
        order && (
          <div className="pg-shop-body">
            <div className="pg-shop-top">
              <div className="pg-shop-kid">
                <div className={cx("pg-shop-portrait", phase === "happy" && "is-happy")}>
                  <KidPortrait look={kid.look} size={84} />
                </div>
                <strong>{kid.name}</strong>
                <span className="pg-shop-count">
                  {n + 1} of {line.length}
                </span>
              </div>
              <div className="pg-shop-bubble" aria-live="polite">
                <div className="pg-shop-order">
                  <ConeArt cone={order} size={112} label={`${kid.name} wants: ${describe(order)}`} />
                </div>
                <p>
                  {say ?? (order.scoops.length === 1 && order.topping === "none" ? "Can I have this one, please?" : "Can I have this, please? Bottom scoop first!")}
                </p>
                {phase === "happy" && <span className="pg-shop-gain">+{lastGain} 😊</span>}
              </div>
              {line.length > n + 1 && (
                <div className="pg-shop-line" aria-label={`${line.length - n - 1} more in line`}>
                  {line.slice(n + 1, n + 4).map((c) => (
                    <KidPortrait key={c.id} look={c.look} size={40} />
                  ))}
                  {line.length - n - 1 > 3 && <span>+{line.length - n - 4}</span>}
                </div>
              )}
            </div>

            <div className="pg-shop-work">
              <div className={cx("pg-shop-counter", shake > 0 && `is-shake-${shake % 2}`)}>
                <ConeArt cone={cone} size={190} label={`Your cone: ${describe(cone)}`} animate />
              </div>
              <div className="pg-shop-controls">
                <div className="pg-shop-flavors" role="group" aria-label="Flavors">
                  {FLAVORS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="pg-shop-flavor"
                      disabled={phase !== "order" || cone.scoops.length >= MAX_SCOOPS}
                      onClick={() => add(f.id)}>
                      <ScoopDot color={f.color} chips={f.chips} />
                      <span>{f.name}</span>
                    </button>
                  ))}
                </div>
                <div className="pg-shop-extras">
                  {TOPPINGS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={cx("pg-shop-flavor is-topping", cone.topping === t.id && "is-on")}
                      aria-pressed={cone.topping === t.id}
                      disabled={phase !== "order"}
                      onClick={() => top(t.id)}>
                      <ToppingIcon id={t.id} />
                      <span>{t.name}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="pg-shop-flavor is-undo"
                    disabled={phase !== "order" || (!cone.scoops.length && cone.topping === "none")}
                    onClick={back}>
                    <FontAwesomeIcon icon={faRotateLeft} />
                    <span>Undo</span>
                  </button>
                </div>
                <div className="pg-shop-actions">
                  <KitButton variant="neutral" icon={faDoorOpen} onClick={close}>
                    Close shop
                  </KitButton>
                  <KitButton size="lg" icon={faIceCream} disabled={phase !== "order" || !cone.scoops.length} onClick={serve}>
                    Serve it!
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
