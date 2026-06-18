import type { Action } from "../engine/types.ts";
import type { BotStrategy, PlayerView } from "./types.ts";

const TILE_WEIGHTS: Record<string, number> = {
  pharaoh: 2,
  god: 2,
  gold: 3,
  nile: 1,
  flood: 1.5,
  "civ:art": 2,
  "civ:religion": 2,
  "civ:writing": 2,
  "civ:agriculture": 2,
  "civ:astronomy": 2,
  "mon:pyramid": 2,
  "mon:temple": 2,
};

function estimateLotValue(view: PlayerView): number {
  return view.auctionTrack.reduce((sum, tile) => {
    if (tile.type === "storeable") {
      const id =
        tile.tile.kind === "civilization"
          ? `civ:${tile.tile.civilization}`
          : tile.tile.kind === "monument"
            ? `mon:${tile.tile.monument}`
            : tile.tile.kind;
      return sum + (TILE_WEIGHTS[id] ?? 1);
    }
    if (tile.type === "disaster") return -2;
    return 0;
  }, 0);
}

export const thresholdStrategy: BotStrategy = {
  name: "threshold",
  chooseAction(view, legal) {
    const bids = legal.filter((a): a is Extract<Action, { type: "bid" }> => a.type === "bid");
    const pass = legal.find((a) => a.type === "pass");
    if (bids.length > 0) {
      const lotValue = estimateLotValue(view);
      const minBid = Math.min(...bids.map((b) => b.sun));
      if (lotValue >= minBid + 1) {
        return bids.reduce((best, b) => (b.sun < best.sun ? b : best));
      }
      if (pass) return pass;
    }
    const draw = legal.find((a) => a.type === "draw_tile");
    if (draw) return draw;
    const invoke = legal.find((a) => a.type === "invoke_ra");
    if (invoke && view.auctionTrack.length >= 4) return invoke;
    return legal[0];
  },
};
