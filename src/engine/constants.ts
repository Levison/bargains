import type { CivilizationType, MonumentType } from "./types.ts";

export const AUCTION_TRACK_MAX = 8;

export const CIVILIZATION_TYPES: CivilizationType[] = [
  "art",
  "religion",
  "writing",
  "agriculture",
  "astronomy",
];

export const MONUMENT_TYPES: MonumentType[] = [
  "sphinx",
  "pyramid",
  "obelisk",
  "statue",
  "mortuary",
  "shrine",
  "temple",
  "step_pyramid",
];

/** Sun Boat track length (epoch ends when position reaches this value) */
export function sunBoatTrackMax(playerCount: number): number {
  switch (playerCount) {
    case 2:
      return 6;
    case 3:
      return 8;
    case 4:
      return 9;
    case 5:
      return 10;
    default:
      throw new Error(`Invalid player count: ${playerCount}`);
  }
}

export const STARTING_SUN_GROUPS: Record<number, number[][]> = {
  2: [
    [9, 6, 5, 2],
    [8, 7, 4, 3],
  ],
  3: [
    [13, 8, 5, 2],
    [12, 9, 6, 3],
    [11, 10, 7, 4],
  ],
  4: [
    [13, 6, 2],
    [12, 7, 3],
    [11, 8, 4],
    [10, 9, 5],
  ],
  5: [
    [16, 7, 2],
    [15, 8, 3],
    [14, 9, 4],
    [13, 10, 5],
    [12, 11, 6],
  ],
};

export const TILE_LABELS: Record<string, string> = {
  pharaoh: "PHR",
  god: "GOD",
  gold: "GLD",
  nile: "NIL",
  flood: "FLD",
  ra: "RA",
  "disaster:funeral": "FUN",
  "disaster:drought": "DRY",
  "disaster:war": "WAR",
  "disaster:earthquake": "QUA",
  "civ:art": "ART",
  "civ:religion": "REL",
  "civ:writing": "WR",
  "civ:agriculture": "AGR",
  "civ:astronomy": "AST",
  "mon:sphinx": "SPH",
  "mon:pyramid": "PYR",
  "mon:obelisk": "OBL",
  "mon:statue": "STA",
  "mon:mortuary": "MOR",
  "mon:shrine": "SHR",
  "mon:temple": "TMP",
  "mon:step_pyramid": "STP",
};

export const TILE_COLORS: Record<string, string> = {
  pharaoh: "#d4a017",
  god: "#7b4fbe",
  gold: "#f0c040",
  nile: "#2e6db4",
  flood: "#4ecdc4",
  ra: "#e8a838",
  "disaster:funeral": "#c0392b",
  "disaster:drought": "#c0392b",
  "disaster:war": "#c0392b",
  "disaster:earthquake": "#c0392b",
};
