import type { StoreableTile, Tile } from "./types.ts";
import { CIVILIZATION_TYPES, MONUMENT_TYPES } from "./constants.ts";

function storeable(tile: StoreableTile): Tile {
  return { type: "storeable", tile };
}

export function buildTileBag(): Tile[] {
  const tiles: Tile[] = [];

  for (let i = 0; i < 30; i++) tiles.push({ type: "ra" });
  for (let i = 0; i < 8; i++) tiles.push(storeable({ kind: "god" }));
  for (let i = 0; i < 25; i++) tiles.push(storeable({ kind: "pharaoh" }));
  for (let i = 0; i < 25; i++) tiles.push(storeable({ kind: "nile" }));
  for (let i = 0; i < 12; i++) tiles.push(storeable({ kind: "flood" }));
  for (let i = 0; i < 5; i++) tiles.push(storeable({ kind: "gold" }));

  for (const civilization of CIVILIZATION_TYPES) {
    for (let i = 0; i < 5; i++) {
      tiles.push(storeable({ kind: "civilization", civilization }));
    }
  }

  for (const monument of MONUMENT_TYPES) {
    for (let i = 0; i < 5; i++) {
      tiles.push(storeable({ kind: "monument", monument }));
    }
  }

  for (let i = 0; i < 2; i++) tiles.push({ type: "disaster", disaster: "funeral" });
  for (let i = 0; i < 2; i++) tiles.push({ type: "disaster", disaster: "drought" });
  for (let i = 0; i < 4; i++) tiles.push({ type: "disaster", disaster: "war" });
  for (let i = 0; i < 2; i++) tiles.push({ type: "disaster", disaster: "earthquake" });

  return tiles;
}

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function isPermanentTile(tile: StoreableTile): boolean {
  return tile.kind === "pharaoh" || tile.kind === "nile" || tile.kind === "monument";
}

export function isGoddable(tile: Tile): boolean {
  if (tile.type === "ra") return false;
  if (tile.type === "disaster") return true;
  return tile.tile.kind !== "god";
}

export function disastersInLot(tiles: Tile[]): import("./types.ts").DisasterType[] {
  return tiles
    .filter((t): t is Extract<Tile, { type: "disaster" }> => t.type === "disaster")
    .map((t) => t.disaster);
}

export function storeableFromTile(tile: Tile): StoreableTile | null {
  if (tile.type === "storeable") return tile.tile;
  return null;
}
