import { dealQuilt } from "./puzzle";
import type { DealRequest } from "./dealer";

self.onmessage = (e: MessageEvent<DealRequest>) => {
  self.postMessage(dealQuilt(e.data.n, e.data.difficulty));
};
