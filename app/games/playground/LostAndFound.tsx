import { faCheck, faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useRef, useState } from "react";
import { KitButton, KitDialog } from "~/components/game/GameKit";
import type { Game } from "~/gameCatalog";
import { sfx } from "./audio";
import { KidPortrait } from "./KidPortrait";
import { isPair, makeDeck, memoryReward, type Card } from "./memory";
import { cx, type Customer } from "./ShopFrame";

/**
 * A kid lost their toys around the park. Flip two cards at a time; a match
 * puts that toy back in their arms. No timer, no losing: just finding.
 */
export function LostAndFound({
  game,
  open,
  kid,
  pairs,
  onFound,
  onClose,
}: {
  game: Game;
  open: boolean;
  kid: Customer | null;
  pairs: number;
  onFound: (smiles: number) => void;
  onClose: () => void;
}) {
  const [deck, setDeck] = useState<Card[]>([]);
  const [up, setUp] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [misses, setMisses] = useState(0);
  const [done, setDone] = useState<number | null>(null);
  const [say, setSay] = useState<string | null>(null);
  const timer = useRef(0);

  useEffect(() => {
    if (!open) return;
    setDeck(makeDeck(pairs));
    setUp([]);
    setMatched(new Set());
    setMisses(0);
    setDone(null);
    setSay(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const flip = (c: Card) => {
    if (done !== null || up.length >= 2 || up.includes(c.i) || matched.has(c.i)) return;
    sfx.flip();
    const next = [...up, c.i];
    setUp(next);
    if (next.length < 2) return;
    const [a, b] = next.map((i) => deck[i]);
    if (isPair(a, b)) {
      timer.current = window.setTimeout(() => {
        sfx.serve();
        const m = new Set(matched);
        m.add(a.i);
        m.add(b.i);
        setMatched(m);
        setUp([]);
        setSay(`You found my ${a.toy.name.toLowerCase()}!`);
        if (m.size === deck.length) {
          const gain = memoryReward(pairs, misses);
          timer.current = window.setTimeout(() => {
            sfx.unlock();
            setDone(gain);
            onFound(gain);
          }, 700);
        }
      }, 450);
    } else {
      setMisses((x) => x + 1);
      timer.current = window.setTimeout(() => {
        setUp([]);
        setSay(["Hmm, not those. Try again!", "Keep looking!", "Remember where they were!"][misses % 3]);
      }, 950);
    }
  };

  const found = matched.size / 2;
  const cols = deck.length > 10 ? 4 : deck.length > 8 ? 5 : 4;

  return (
    <KitDialog game={game} open={open} onClose={onClose} icon={faMagnifyingGlass} title="Lost & Found" className="pg-shop is-lost">
      {kid && (
        <div className="pg-shop-body">
          <div className="pg-shop-top">
            <div className="pg-shop-kid">
              <div className={cx("pg-shop-portrait", done !== null && "is-happy")}>
                <KidPortrait look={kid.look} size={84} />
              </div>
              <strong>{kid.name}</strong>
              <span className="pg-shop-count">
                {found} of {pairs} found
              </span>
            </div>
            <div className="pg-shop-bubble" aria-live="polite">
              <p>
                {done !== null
                  ? `Yay, you found all my toys! Thank you! +${done} smiles`
                  : say ?? "Oh no, I lost my toys! Can you help me find them? Tap two cards to find a matching pair."}
              </p>
            </div>
          </div>
          {done === null ? (
            <div className="pg-memory" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }} role="grid" aria-label="Toy cards">
              {deck.map((c) => {
                const shown = up.includes(c.i) || matched.has(c.i);
                return (
                  <button
                    key={c.i}
                    type="button"
                    className={cx("pg-card", shown && "is-up", matched.has(c.i) && "is-matched")}
                    aria-label={shown ? c.toy.name : "Hidden card"}
                    onClick={() => flip(c)}>
                    <span className="pg-card-inner">
                      <span className="pg-card-back" aria-hidden>
                        ?
                      </span>
                      <span className="pg-card-face" style={{ background: c.toy.color }} aria-hidden>
                        {c.toy.emoji}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="pg-shop-done">
              <div className="pg-found-row" aria-hidden>
                {deck
                  .filter((c, i, all) => all.findIndex((d) => d.toy.id === c.toy.id) === i)
                  .map((c) => (
                    <span key={c.toy.id} className="pg-card-face is-mini" style={{ background: c.toy.color }}>
                      {c.toy.emoji}
                    </span>
                  ))}
              </div>
              <KitButton icon={faCheck} onClick={onClose}>
                You're welcome!
              </KitButton>
            </div>
          )}
        </div>
      )}
    </KitDialog>
  );
}
