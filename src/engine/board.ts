import type { Board, Player } from "./types.ts";
import { AUCTION_TRACK_MAX, STARTING_SUN_GROUPS, sunBoatTrackMax } from "./constants.ts";
import { buildTileBag, shuffle } from "./tiles.ts";
import { highestSunPlayerId } from "./scoring.ts";

export function createBoard(
  playerCount: number,
  gameId: string,
  rng: () => number = Math.random,
): Board {
  if (playerCount < 2 || playerCount > 5) {
    throw new Error("Player count must be 2-5");
  }

  const groups = STARTING_SUN_GROUPS[playerCount];
  const shuffledGroups = shuffle([...groups], rng);
  const players: Player[] = shuffledGroups.map((suns) => ({
    faceUpSuns: [...suns].sort((a, b) => b - a),
    faceDownSuns: [],
    tiles: [],
    score: 0,
  }));

  const deck = shuffle(buildTileBag(), rng);
  const currentPlayerId = highestSunPlayerId(players);

  return {
    gameId,
    playerCount,
    sunBoatPosition: 0,
    auctionTrack: [],
    centerSun: 1,
    epoch: 1,
    deck,
    players,
    currentPlayerId,
    gameMode: { mode: "start_turn" },
    raPlayerId: currentPlayerId,
  };
}

export function sunBoatAtEnd(board: Board): boolean {
  return board.sunBoatPosition >= sunBoatTrackMax(board.playerCount);
}

export function auctionTrackFull(board: Board): boolean {
  return board.auctionTrack.length >= AUCTION_TRACK_MAX;
}

export function hasFaceUpSuns(player: Player): boolean {
  return player.faceUpSuns.length > 0;
}

export function isStillInPlay(board: Board, playerId: number): boolean {
  return hasFaceUpSuns(board.players[playerId]);
}

export function someoneStillInPlay(board: Board): boolean {
  return board.players.some((_, id) => isStillInPlay(board, id));
}

export function noOneLeftInPlay(board: Board): boolean {
  return !someoneStillInPlay(board);
}

export function playerCycle(board: Board, fromId?: number): number[] {
  const start = fromId ?? board.currentPlayerId;
  const n = board.playerCount;
  return Array.from({ length: n }, (_, i) => (start + i) % n);
}

export function auctionOrder(board: Board, raPlayerId: number): number[] {
  const cycle = playerCycle(board, raPlayerId);
  const order = cycle.slice(1).concat(cycle[0]);
  return order.filter((id) => isStillInPlay(board, id));
}

export function faceUpSunsBeating(player: Player, minExclusive?: number): number[] {
  if (minExclusive === undefined) return [...player.faceUpSuns];
  return player.faceUpSuns.filter((s) => s > minExclusive);
}

export function playerSunsSnapshot(board: Board): Record<number, number[]> {
  const snap: Record<number, number[]> = {};
  for (let i = 0; i < board.players.length; i++) {
    snap[i] = [...board.players[i].faceUpSuns];
  }
  return snap;
}

export function exchangeSun(board: Board, playerId: number, bidSun: number): Board {
  const players = board.players.map((p, id) => {
    if (id !== playerId) return p;
    const faceUp = p.faceUpSuns.filter((s) => s !== bidSun);
    return {
      ...p,
      faceUpSuns: faceUp,
      faceDownSuns: [...p.faceDownSuns, board.centerSun],
    };
  });
  return { ...board, players, centerSun: bidSun };
}

export function advancePlayer(board: Board, fromRaPlayer = false): Board {
  const start = fromRaPlayer ? board.raPlayerId : board.currentPlayerId;
  const n = board.playerCount;
  for (let i = 1; i <= n; i++) {
    const next = (start + i) % n;
    if (isStillInPlay(board, next)) {
      return { ...board, currentPlayerId: next };
    }
  }
  return board;
}

export function cloneBoard(board: Board): Board {
  return structuredClone(board);
}
