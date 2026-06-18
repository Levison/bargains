import type { MonumentType, Player, ScoreBreakdown, StoreableTile } from "./types.ts";
import { isPermanentTile } from "./tiles.ts";

function countTile(tiles: StoreableTile[], kind: StoreableTile["kind"]): number {
  return tiles.filter((t) => t.kind === kind).length;
}

function comparativeScore(
  value: number,
  allValues: number[],
  maxPoints: number,
  minPoints: number,
): number {
  const unique = new Set(allValues);
  if (unique.size < 2) return 0;
  if (value === Math.min(...allValues)) return minPoints;
  if (value === Math.max(...allValues)) return maxPoints;
  return 0;
}

function scoreMonuments(monuments: MonumentType[]): { diversity: number; multiplicity: number } {
  const distinct = new Set(monuments);
  const diversityTable = [0, 1, 2, 3, 4, 5, 6, 10, 15];
  const diversity = diversityTable[distinct.size] ?? 0;

  const counts = new Map<MonumentType, number>();
  for (const m of monuments) counts.set(m, (counts.get(m) ?? 0) + 1);

  let multiplicity = 0;
  for (const count of counts.values()) {
    if (count >= 3) {
      const table = [0, 0, 0, 5, 10, 15];
      multiplicity += table[count] ?? 15;
    }
  }

  return { diversity, multiplicity };
}

export function scoreEpochForPlayer(
  player: Player,
  allPlayers: Player[],
  isFinal: boolean,
): ScoreBreakdown {
  const lines: string[] = [];
  let total = 0;

  const gods = countTile(player.tiles, "god");
  const godPts = gods * 2;
  total += godPts;
  if (gods > 0) lines.push(`${godPts} for ${gods} God tile(s)`);

  const pharaohCounts = allPlayers.map((p) => countTile(p.tiles, "pharaoh"));
  const myPharaohs = countTile(player.tiles, "pharaoh");
  const pharaohPts = comparativeScore(myPharaohs, pharaohCounts, 5, -2);
  total += pharaohPts;
  if (pharaohPts !== 0) lines.push(`${pharaohPts} for Pharaohs (${myPharaohs})`);

  const floods = countTile(player.tiles, "flood");
  const niles = countTile(player.tiles, "nile");
  const nilePts = floods > 0 ? floods + niles : 0;
  total += nilePts;
  if (nilePts > 0) lines.push(`${nilePts} for Nile/Flood (${niles} Nile, ${floods} Flood)`);

  const civTypes = new Set(
    player.tiles
      .filter((t): t is Extract<StoreableTile, { kind: "civilization" }> => t.kind === "civilization")
      .map((t) => t.civilization),
  );
  const civTable = [-5, 0, 0, 5, 10, 15];
  const civPts = civTable[civTypes.size] ?? 0;
  total += civPts;
  if (civPts !== 0) lines.push(`${civPts} for ${civTypes.size} civilization type(s)`);

  const golds = countTile(player.tiles, "gold");
  const goldPts = golds * 3;
  total += goldPts;
  if (golds > 0) lines.push(`${goldPts} for ${golds} Gold`);

  if (isFinal) {
    const monuments = player.tiles
      .filter((t): t is Extract<StoreableTile, { kind: "monument" }> => t.kind === "monument")
      .map((t) => t.monument);
    const { diversity, multiplicity } = scoreMonuments(monuments);
    const monPts = diversity + multiplicity;
    total += monPts;
    if (monPts > 0) lines.push(`${monPts} for Monuments (${diversity} diversity + ${multiplicity} multiplicity)`);

    const sunTotals = allPlayers.map((p) => [...p.faceUpSuns, ...p.faceDownSuns].reduce((a, b) => a + b, 0));
    const mySunTotal = [...player.faceUpSuns, ...player.faceDownSuns].reduce((a, b) => a + b, 0);
    const sunPts = comparativeScore(mySunTotal, sunTotals, 5, -5);
    total += sunPts;
    if (sunPts !== 0) lines.push(`${sunPts} for sun total (${mySunTotal})`);
  }

  return { total, lines };
}

export function applyEpochScoring(
  players: Player[],
  epoch: 1 | 2 | 3,
): { players: Player[]; breakdown: Map<number, ScoreBreakdown> } {
  const isFinal = epoch === 3;
  const breakdown = new Map<number, ScoreBreakdown>();
  const updated = players.map((player, id) => {
    const result = scoreEpochForPlayer(player, players, isFinal);
    breakdown.set(id, result);
    return {
      ...player,
      score: Math.max(0, player.score + result.total),
      tiles: isFinal ? player.tiles : player.tiles.filter(isPermanentTile),
    };
  });
  return { players: updated, breakdown };
}

export function flipAllSuns(players: Player[]): Player[] {
  return players.map((p) => ({
    ...p,
    faceUpSuns: [...p.faceUpSuns, ...p.faceDownSuns].sort((a, b) => b - a),
    faceDownSuns: [],
  }));
}

export function highestSunPlayerId(players: Player[]): number {
  let bestId = 0;
  let bestSun = 0;
  for (let i = 0; i < players.length; i++) {
    const maxSun = Math.max(...players[i].faceUpSuns, ...players[i].faceDownSuns, 0);
    if (maxSun > bestSun) {
      bestSun = maxSun;
      bestId = i;
    }
  }
  return bestId;
}

export function gameWinner(players: Player[]): number {
  const maxScore = Math.max(...players.map((p) => p.score));
  const tied = players
    .map((p, id) => ({ id, score: p.score, maxSun: Math.max(...p.faceUpSuns, ...p.faceDownSuns, 0) }))
    .filter((p) => p.score === maxScore);
  tied.sort((a, b) => b.maxSun - a.maxSun);
  return tied[0].id;
}
