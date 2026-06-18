import type { Action } from "../engine/types.ts";
import type { playerView } from "../engine/actions.ts";

export type PlayerView = ReturnType<typeof playerView>;

export interface BotStrategy {
  name: string;
  chooseAction(view: PlayerView, legal: Action[]): Action;
  chooseBid?(view: PlayerView, legalBids: number[], canPass: boolean): number | "pass";
}

export interface AuctionContext {
  trigger: string;
  currentBid?: number;
  lotSize: number;
}
