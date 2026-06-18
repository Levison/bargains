import type { Action } from "../engine/types.ts";
import type { BotStrategy, PlayerView } from "./types.ts";

function pickRandom<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function randomStrategy(rng: () => number = Math.random): BotStrategy {
  return {
    name: "random",
    chooseAction(view: PlayerView, legal: Action[]): Action {
      if (legal.length === 0) throw new Error("No legal actions");
      const bidActions = legal.filter((a): a is Extract<Action, { type: "bid" }> => a.type === "bid");
      const passAction = legal.find((a) => a.type === "pass");
      if (bidActions.length > 0 && (passAction ? rng() > 0.35 : true)) {
        return pickRandom(bidActions, rng);
      }
      if (passAction) return passAction;
      return pickRandom(legal, rng);
    },
  };
}
