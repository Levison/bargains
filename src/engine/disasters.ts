import type { DisasterResolution, DisasterType, StoreableTile } from "./types.ts";
import { tilesEqual } from "./types.ts";

function relatedTiles(disaster: DisasterType): StoreableTile["kind"][] {
  switch (disaster) {
    case "funeral":
      return ["pharaoh"];
    case "drought":
      return ["flood", "nile"];
    case "war":
      return ["civilization"];
    case "earthquake":
      return ["monument"];
  }
}

function filterRelated(pool: StoreableTile[], disaster: DisasterType): StoreableTile[] {
  const kinds = relatedTiles(disaster);
  if (disaster === "drought") {
    const floods = pool.filter((t) => t.kind === "flood");
    const niles = pool.filter((t) => t.kind === "nile");
    return [...floods, ...niles];
  }
  return pool.filter((t) => kinds.includes(t.kind));
}

export function tryAutoResolve(
  pool: StoreableTile[],
  disaster: DisasterType,
): { auto: true; discarded: StoreableTile[] } | { auto: false } {
  const relevant = filterRelated(pool, disaster);
  if (relevant.length <= 2) {
    return { auto: true, discarded: relevant.slice(0, 2) };
  }
  return { auto: false };
}

export function tryAutoResolveAll(
  pool: StoreableTile[],
  disasters: DisasterType[],
): { pool: StoreableTile[]; resolved: DisasterResolution[]; pending: DisasterType[] } {
  let current = [...pool];
  const resolved: DisasterResolution[] = [];
  const pending: DisasterType[] = [];

  for (const disaster of disasters) {
    const result = tryAutoResolve(current, disaster);
    if (result.auto) {
      for (const tile of result.discarded) {
        const idx = current.findIndex((t) => tilesEqual(t, tile));
        if (idx >= 0) current.splice(idx, 1);
      }
      resolved.push({ disaster, discarded: result.discarded });
    } else {
      pending.push(disaster);
    }
  }

  return { pool: current, resolved, pending };
}

export function removeTiles(pool: StoreableTile[], toRemove: StoreableTile[]): StoreableTile[] {
  const copy = [...pool];
  for (const tile of toRemove) {
    const idx = copy.findIndex((t) => tilesEqual(t, tile));
    if (idx >= 0) copy.splice(idx, 1);
  }
  return copy;
}
