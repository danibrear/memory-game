import type { ReactNode } from "react";
import type { KidLook } from "./config";
import { KidPortrait } from "./KidPortrait";

export interface Customer {
  /** The kid's id in the park, or a negative number for a passer-by. */
  id: number;
  name: string;
  look: KidLook;
}

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** The customer at the front of the line, what they want, and who's next. */
export function ShopCustomer({
  line,
  n,
  happy,
  order,
  say,
  gain,
}: {
  line: Customer[];
  n: number;
  happy: boolean;
  /** A picture of what they want. */
  order: ReactNode;
  say: string;
  gain: number | null;
}) {
  const kid = line[n];
  return (
    <div className="pg-shop-top">
      <div className="pg-shop-kid">
        <div className={cx("pg-shop-portrait", happy && "is-happy")}>
          <KidPortrait look={kid.look} size={84} />
        </div>
        <strong>{kid.name}</strong>
        <span className="pg-shop-count">
          {n + 1} of {line.length}
        </span>
      </div>
      <div className="pg-shop-bubble" aria-live="polite">
        <div className="pg-shop-order">{order}</div>
        <p>{say}</p>
        {gain !== null && <span className="pg-shop-gain">+{gain} 😊</span>}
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
  );
}
