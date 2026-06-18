export type CivilizationType = "art" | "religion" | "writing" | "agriculture" | "astronomy";

export type MonumentType =
  | "sphinx"
  | "pyramid"
  | "obelisk"
  | "statue"
  | "mortuary"
  | "shrine"
  | "temple"
  | "step_pyramid";

export type DisasterType = "funeral" | "drought" | "war" | "earthquake";

export type StoreableTile =
  | { kind: "pharaoh" }
  | { kind: "god" }
  | { kind: "gold" }
  | { kind: "nile" }
  | { kind: "flood" }
  | { kind: "civilization"; civilization: CivilizationType }
  | { kind: "monument"; monument: MonumentType };

export type Tile =
  | { type: "storeable"; tile: StoreableTile }
  | { type: "ra" }
  | { type: "disaster"; disaster: DisasterType };

export type AuctionTrigger =
  | "ra_tile_drawn"
  | "invoke_ra_voluntary"
  | "invoke_ra_track_full";

export type Epoch = 1 | 2 | 3;

export interface Player {
  faceUpSuns: number[];
  faceDownSuns: number[];
  tiles: StoreableTile[];
  score: number;
}

export type GameMode =
  | { mode: "start_turn" }
  | {
      mode: "in_auction";
      trigger: AuctionTrigger;
      order: number[];
      currentBid?: { playerId: number; sun: number };
      raPlayerId: number;
      auctionIndex: number;
      bids: { playerId: number; sun: number }[];
      passes: number[];
    }
  | { mode: "using_god"; usedAtLeastOne: boolean }
  | {
      mode: "resolve_disasters";
      context: "auction" | "god";
      auctionWinnerId?: number;
      auctionWinningSun?: number;
      pool: StoreableTile[];
      resolved: DisasterResolution[];
      pending: DisasterType[];
      firstPick?: StoreableTile;
    }
  | { mode: "epoch_scoring"; epoch: Epoch; breakdown: Map<number, ScoreBreakdown> }
  | { mode: "game_over"; winnerId: number };

export interface DisasterResolution {
  disaster: DisasterType;
  discarded: StoreableTile[];
}

export interface ScoreBreakdown {
  total: number;
  lines: string[];
}

export interface Board {
  gameId: string;
  playerCount: number;
  sunBoatPosition: number;
  auctionTrack: Tile[];
  centerSun: number;
  epoch: Epoch;
  deck: Tile[];
  players: Player[];
  currentPlayerId: number;
  gameMode: GameMode;
  raPlayerId: number;
}

export type Action =
  | { type: "draw_tile" }
  | { type: "invoke_ra" }
  | { type: "enter_god_mode" }
  | { type: "god_take"; tileIndex: number }
  | { type: "finish_gods" }
  | { type: "bid"; sun: number }
  | { type: "pass" }
  | { type: "discard_for_disaster"; tile: StoreableTile }
  | { type: "begin_new_epoch" };

export function tileId(tile: Tile): string {
  if (tile.type === "ra") return "ra";
  if (tile.type === "disaster") return `disaster:${tile.disaster}`;
  const s = tile.tile;
  switch (s.kind) {
    case "pharaoh":
      return "pharaoh";
    case "god":
      return "god";
    case "gold":
      return "gold";
    case "nile":
      return "nile";
    case "flood":
      return "flood";
    case "civilization":
      return `civ:${s.civilization}`;
    case "monument":
      return `mon:${s.monument}`;
  }
}

export function storeableId(tile: StoreableTile): string {
  return tileId({ type: "storeable", tile });
}

export function tilesEqual(a: StoreableTile, b: StoreableTile): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "civilization" && b.kind === "civilization")
    return a.civilization === b.civilization;
  if (a.kind === "monument" && b.kind === "monument") return a.monument === b.monument;
  return true;
}

export function tileEquals(a: Tile, b: Tile): boolean {
  if (a.type !== b.type) return false;
  if (a.type === "ra" && b.type === "ra") return true;
  if (a.type === "disaster" && b.type === "disaster") return a.disaster === b.disaster;
  if (a.type === "storeable" && b.type === "storeable") return tilesEqual(a.tile, b.tile);
  return false;
}
