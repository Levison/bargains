import type { DisasterResolution, Epoch } from "../engine/types.ts";

export interface AuctionEvent {
  gameId: string;
  epoch: Epoch;
  auctionIndex: number;
  trigger: "ra_tile_drawn" | "invoke_ra_voluntary" | "invoke_ra_track_full";
  raPlayerId: number;
  lotTiles: string[];
  centerSunBefore: number;
  bids: { playerId: number; sun: number }[];
  passes: number[];
  outcome: "won" | "all_pass_tiles_remain" | "all_pass_tiles_discarded";
  winnerId?: number;
  winningSun?: number;
  centerSunAfter: number;
  playerSunsBefore: Record<number, number[]>;
  epochProgress: number;
  tilesRemainingInBag: number;
}

export type GameEvent =
  | { type: "tile_drawn"; playerId: number; tile: string; wasRa: boolean }
  | { type: "auction_started"; auctionIndex: number; trigger: AuctionEvent["trigger"]; raPlayerId: number; lotTiles: string[]; centerSunBefore: number }
  | ({ type: "auction_resolved" } & AuctionEvent)
  | { type: "god_spent"; playerId: number; takenTile: string }
  | { type: "disaster_resolved"; playerId: number; resolved: DisasterResolution[] }
  | { type: "epoch_scored"; epoch: Epoch; breakdown: Record<number, { total: number; lines: string[] }> }
  | { type: "epoch_end_trigger"; reason: "sun_boat_full" | "all_suns_used" }
  | { type: "game_end"; winnerId: number; scores: number[] };

export interface GameLogMetadata {
  gameId: string;
  playerCount: number;
  strategies?: string[];
  seed?: number;
  startedAt: string;
  mode: "human" | "sim";
}

export interface GameLog {
  metadata: GameLogMetadata;
  events: GameEvent[];
}
