import type { Action } from "../engine/types.ts";
import type { BotStrategy, PlayerView } from "./types.ts";

function lotValue(view: PlayerView): number {
  // Re-export estimate logic inline to avoid circular import
  return view.auctionTrack.reduce((sum, tile) => {
    if (tile.type === "storeable") {
      if (tile.tile.kind === "gold") return sum + 3;
      if (tile.tile.kind === "god") return sum + 2;
      if (tile.tile.kind === "pharaoh") return sum + 2;
      return sum + 1;
    }
    if (tile.type === "disaster") return sum - 3;
    return sum;
  }, 0);
}

export const sunConservationStrategy: BotStrategy = {
  name: "sun_conservation",
  chooseAction(view, legal) {
    const bids = legal.filter((a): a is Extract<Action, { type: "bid" }> => a.type === "bid");
    const pass = legal.find((a) => a.type === "pass");

    if (bids.length > 0) {
      const value = lotValue(view);
      const sorted = [...bids].sort((a, b) => a.sun - b.sun);
      const affordable = sorted.find((b) => value >= b.sun * 1.5);
      if (affordable) return affordable;
      if (pass) return pass;
    }

    if (view.sunBoatPosition >= 4) {
      const invoke = legal.find((a) => a.type === "invoke_ra");
      if (invoke) return invoke;
    }

    const draw = legal.find((a) => a.type === "draw_tile");
    if (draw) return draw;

    return legal[0];
  },
};
