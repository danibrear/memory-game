import { faCheck, faDoorOpen, faPuzzlePiece } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { KitButton, KitDialog } from "~/components/game/GameKit";
import type { Game } from "~/gameCatalog";
import { sfx } from "./audio";
import { fits, puzzleReward, shuffledPieces, slotAt, type PuzzleSize } from "./puzzle";
import { cx } from "./ShopFrame";

interface Drag {
  id: number;
  pointer: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  moved: boolean;
}

/**
 * A postcard of her park, cut into pieces. Drag a piece onto the board, or
 * tap a piece and then tap where it goes. Wrong spots just bounce back.
 */
export function PicturePuzzle({
  game,
  open,
  image,
  size,
  onSolved,
  onClose,
}: {
  game: Game;
  open: boolean;
  /** Postcard picture (data URL), 4:3. */
  image: string | null;
  size: PuzzleSize;
  onSolved: (smiles: number) => void;
  onClose: (solved: boolean) => void;
}) {
  const [tray, setTray] = useState<number[]>([]);
  const [placed, setPlaced] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [misses, setMisses] = useState(0);
  const [bounce, setBounce] = useState<{ id: number; n: number } | null>(null);
  const [say, setSay] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [boardW, setBoardW] = useState(420);
  /** Wide screens put the pieces beside the board so it all fits without scrolling. */
  const [side, setSide] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const timer = useRef(0);

  useEffect(() => {
    if (!open) return;
    setTray(shuffledPieces(size));
    setPlaced(new Set());
    setSelected(null);
    setDrag(null);
    setMisses(0);
    setSay(null);
    setDone(null);
    const wide = window.innerWidth >= 780;
    setSide(wide);
    setBoardW(Math.max(240, Math.min(420, window.innerWidth - 80, ((window.innerHeight - 300) * 4) / 3)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const boardH = Math.round((boardW * 3) / 4);
  const pw = boardW / size.cols;
  const ph = boardH / size.rows;
  const trayScale = side ? (size.cols * size.rows > 4 ? 0.5 : 0.55) : size.cols * size.rows > 6 ? 0.5 : 0.62;

  const pieceStyle = (id: number, scale = 1): CSSProperties => {
    const c = id % size.cols;
    const r = Math.floor(id / size.cols);
    return {
      width: pw * scale,
      height: ph * scale,
      backgroundImage: image ? `url(${image})` : undefined,
      backgroundSize: `${boardW * scale}px ${boardH * scale}px`,
      backgroundPosition: `${-c * pw * scale}px ${-r * ph * scale}px`,
    };
  };

  const tryPlace = (id: number, slot: number) => {
    if (slot < 0 || placed.has(slot)) return false;
    if (!fits(id, slot)) {
      sfx.nope();
      setMisses((m) => m + 1);
      setBounce({ id, n: Date.now() });
      setSay(["Hmm, that piece goes somewhere else.", "Look at the picture on the piece!", "Try another spot!"][misses % 3]);
      return false;
    }
    sfx.place();
    const next = new Set(placed);
    next.add(id);
    setPlaced(next);
    setTray((t) => t.filter((x) => x !== id));
    setSelected(null);
    setSay(next.size === size.cols * size.rows ? null : ["Perfect fit!", "Great job!", "Yes, that's it!", "You've got it!"][next.size % 4]);
    if (next.size === size.cols * size.rows) {
      const gain = puzzleReward(size, misses);
      timer.current = window.setTimeout(() => {
        sfx.unlock();
        setDone(gain);
        onSolved(gain);
      }, 500);
    }
    return true;
  };

  const onDown = (e: ReactPointerEvent<HTMLButtonElement>, id: number) => {
    if (done !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id, pointer: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, moved: false });
  };
  const onMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setDrag({ ...drag, dx, dy, moved: drag.moved || Math.hypot(dx, dy) > 6 });
  };
  const onUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) {
      // A tap: pick this piece, then tap a spot on the board.
      sfx.tap();
      setSelected((s) => (s === d.id ? null : d.id));
      return;
    }
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const slot = slotAt(size, rect.width, rect.height, e.clientX - rect.left, e.clientY - rect.top);
    if (slot >= 0) tryPlace(d.id, slot);
  };

  const tapSlot = (slot: number) => {
    if (selected === null || placed.has(slot)) return;
    tryPlace(selected, slot);
  };

  const close = () => {
    window.clearTimeout(timer.current);
    onClose(done !== null);
  };

  const total = size.cols * size.rows;

  return (
    <KitDialog game={game} open={open} onClose={close} icon={faPuzzlePiece} title="Picture Puzzle" className="pg-shop is-puzzle">
      {done !== null ? (
        <div className="pg-shop-done">
          <div className="pg-postcard" style={{ width: boardW, height: boardH, backgroundImage: image ? `url(${image})` : undefined }} />
          <p className="pg-dialog-text">You put your whole playground back together! +{done} smiles</p>
          <KitButton icon={faCheck} onClick={close}>
            Yay!
          </KitButton>
        </div>
      ) : (
        <div className="pg-puzzle">
          <p className="pg-puzzle-say" aria-live="polite">
            {say ??
              (placed.size
                ? `${placed.size} of ${total} pieces done!`
                : "The mail carrier brought a postcard of your playground, but it's all mixed up! Drag each piece to the right spot, or tap a piece and then tap its spot.")}
          </p>
          <div className={cx("pg-puzzle-area", side && "is-side")}>
          <div
            ref={boardRef}
            className="pg-puzzle-board"
            style={{
              width: boardW,
              height: boardH,
              gridTemplateColumns: `repeat(${size.cols}, 1fr)`,
              gridTemplateRows: `repeat(${size.rows}, 1fr)`,
            }}>
            <div className="pg-puzzle-ghost" style={{ backgroundImage: image ? `url(${image})` : undefined }} aria-hidden />
            {Array.from({ length: total }, (_, slot) =>
              placed.has(slot) ? (
                <div key={slot} className="pg-puzzle-piece is-placed" style={pieceStyle(slot)} aria-label={`Piece ${slot + 1}, in place`} />
              ) : (
                <button
                  key={slot}
                  type="button"
                  className={cx("pg-puzzle-slot", selected !== null && "is-ready")}
                  aria-label={`Spot ${slot + 1}`}
                  onClick={() => tapSlot(slot)}
                />
              ),
            )}
          </div>
          <div
            className="pg-puzzle-tray"
            role="group"
            aria-label="Puzzle pieces"
            style={side ? { width: Math.ceil(pw * trayScale) * 2 + 30 } : undefined}>
            {tray.map((id) => {
              const dragging = drag?.id === id;
              const bouncing = bounce?.id === id;
              return (
                <button
                  key={bouncing ? `${id}-${bounce.n}` : id}
                  type="button"
                  className={cx(
                    "pg-puzzle-piece",
                    selected === id && "is-selected",
                    dragging && drag.moved && "is-dragging",
                    bouncing && "is-bounce",
                  )}
                  style={{
                    ...pieceStyle(id, trayScale),
                    transform: dragging && drag.moved ? `translate(${drag.dx}px, ${drag.dy}px) scale(${1 / trayScale})` : undefined,
                  }}
                  aria-label={`Puzzle piece${selected === id ? ", picked" : ""}`}
                  aria-pressed={selected === id}
                  data-piece={id}
                  onPointerDown={(e) => onDown(e, id)}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={() => setDrag(null)}
                />
              );
            })}
          </div>
          </div>
          <div className="pg-shop-actions">
            <KitButton variant="neutral" icon={faDoorOpen} onClick={close}>
              Maybe later
            </KitButton>
            <span className="pg-shop-count">
              {placed.size} / {total}
            </span>
          </div>
        </div>
      )}
    </KitDialog>
  );
}
