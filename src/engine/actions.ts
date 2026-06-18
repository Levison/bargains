import type {
  Action,
  AuctionTrigger,
  Board,
  GameMode,
  StoreableTile,
  Tile,
} from "./types.ts";
import { tileId } from "./types.ts";
import { AUCTION_TRACK_MAX } from "./constants.ts";
import {
  advancePlayer,
  auctionOrder,
  auctionTrackFull,
  exchangeSun,
  faceUpSunsBeating,
  isStillInPlay,
  noOneLeftInPlay,
  playerSunsSnapshot,
  sunBoatAtEnd,
} from "./board.ts";
import { disastersInLot, isGoddable, storeableFromTile } from "./tiles.ts";
import { removeTiles, tryAutoResolveAll } from "./disasters.ts";
import {
  applyEpochScoring,
  flipAllSuns,
  gameWinner,
  highestSunPlayerId,
} from "./scoring.ts";
import type { GameEvent } from "../log/types.ts";

export interface ApplyResult {
  board: Board;
  events: GameEvent[];
}

function emit(events: GameEvent[], ...items: GameEvent[]): GameEvent[] {
  return events.concat(items);
}

function triggerFromMode(mode: GameMode): AuctionTrigger | null {
  if (mode.mode !== "in_auction") return null;
  return mode.trigger;
}

function startAuction(board: Board, trigger: AuctionTrigger, auctionIndex: number): Board {
  const raPlayerId = board.raPlayerId;
  const order = auctionOrder(board, raPlayerId);
  return {
    ...board,
    gameMode: {
      mode: "in_auction",
      trigger,
      order,
      raPlayerId,
      auctionIndex,
      bids: [],
      passes: [],
    },
  };
}

function endEpochScoring(board: Board, events: GameEvent[]): ApplyResult {
  const { players, breakdown } = applyEpochScoring(board.players, board.epoch);
  const scoringEvent: GameEvent = {
    type: "epoch_scored",
    epoch: board.epoch,
    breakdown: Object.fromEntries(
      [...breakdown.entries()].map(([id, b]) => [id, { total: b.total, lines: b.lines }]),
    ),
  };
  events = emit(events, scoringEvent);

  if (board.epoch === 3) {
    const winnerId = gameWinner(players);
    return {
      board: {
        ...board,
        players,
        auctionTrack: [],
        gameMode: { mode: "game_over", winnerId },
      },
      events: emit(events, { type: "game_end", winnerId, scores: players.map((p) => p.score) }),
    };
  }

  const flipped = flipAllSuns(players);
  const nextEpoch = (board.epoch + 1) as 1 | 2 | 3;
  const nextPlayer = highestSunPlayerId(flipped);

  return {
    board: {
      ...board,
      players: flipped,
      epoch: nextEpoch,
      sunBoatPosition: 0,
      auctionTrack: [],
      currentPlayerId: nextPlayer,
      raPlayerId: nextPlayer,
      gameMode: { mode: "epoch_scoring", epoch: board.epoch, breakdown },
    },
    events,
  };
}

function checkEpochEnd(board: Board, events: GameEvent[]): ApplyResult | null {
  if (noOneLeftInPlay(board)) {
    return endEpochScoring(board, events);
  }
  return null;
}

function finishAuctionWin(
  board: Board,
  winnerId: number,
  winningSun: number,
  events: GameEvent[],
  auctionMeta: {
    trigger: AuctionTrigger;
    bids: { playerId: number; sun: number }[];
    passes: number[];
    centerSunBefore: number;
    lotTiles: string[];
    auctionIndex: number;
  },
): ApplyResult {
  const storeables = board.auctionTrack
    .map(storeableFromTile)
    .filter((t): t is StoreableTile => t !== null);
  const disasters = disastersInLot(board.auctionTrack);
  const playerTiles = board.players[winnerId].tiles;
  const pool = [...playerTiles, ...storeables];
  const { pool: remaining, resolved, pending } = tryAutoResolveAll(pool, disasters);

  if (pending.length > 0) {
    return {
      board: {
        ...board,
        gameMode: {
          mode: "resolve_disasters",
          context: "auction",
          auctionWinnerId: winnerId,
          auctionWinningSun: winningSun,
          pool: remaining,
          resolved,
          pending,
        },
      },
      events,
    };
  }

  const newTiles = remaining.slice(playerTiles.length);
  const players = board.players.map((p, id) =>
    id === winnerId ? { ...p, tiles: [...p.tiles, ...newTiles] } : p,
  );
  let next = exchangeSun({ ...board, players }, winnerId, winningSun);
  next = {
    ...next,
    auctionTrack: [],
    gameMode: { mode: "start_turn" },
    currentPlayerId: winnerId,
  };
  next = advancePlayer(next, true);

  events = emit(events, {
    type: "auction_resolved",
    ...auctionMeta,
    outcome: "won",
    winnerId,
    winningSun,
    centerSunAfter: next.centerSun,
  });

  if (resolved.length > 0) {
    events = emit(events, { type: "disaster_resolved", playerId: winnerId, resolved });
  }

  const epochCheck = checkEpochEnd(next, events);
  return epochCheck ?? { board: next, events };
}

function finishAllPass(
  board: Board,
  trigger: AuctionTrigger,
  events: GameEvent[],
  auctionMeta: Omit<
    Extract<GameEvent, { type: "auction_resolved" }>,
    "outcome" | "winnerId" | "winningSun" | "centerSunAfter"
  >,
): ApplyResult {
  let next = board;
  let outcome: "all_pass_tiles_remain" | "all_pass_tiles_discarded" = "all_pass_tiles_remain";

  if (trigger === "invoke_ra_track_full") {
    next = { ...next, auctionTrack: [] };
    outcome = "all_pass_tiles_discarded";
  }

  next = {
    ...next,
    gameMode: { mode: "start_turn" },
    currentPlayerId: board.raPlayerId,
  };
  next = advancePlayer(next, true);

  events = emit(events, {
    ...auctionMeta,
    type: "auction_resolved",
    outcome,
    centerSunAfter: next.centerSun,
  });

  const epochCheck = checkEpochEnd(next, events);
  return epochCheck ?? { board: next, events };
}

function completeAuction(
  board: Board,
  bestBid: { playerId: number; sun: number } | null,
  bids: { playerId: number; sun: number }[],
  passes: number[],
  auctionIndex: number,
  events: GameEvent[],
): ApplyResult {
  const mode = board.gameMode;
  if (mode.mode !== "in_auction") throw new Error("Not in auction");

  const meta = {
    gameId: board.gameId,
    epoch: board.epoch,
    trigger: mode.trigger,
    raPlayerId: mode.raPlayerId,
    lotTiles: board.auctionTrack.map(tileId),
    centerSunBefore: board.centerSun,
    bids,
    passes,
    auctionIndex,
    playerSunsBefore: playerSunsSnapshot(board),
    epochProgress: board.sunBoatPosition,
    tilesRemainingInBag: board.deck.length,
  };

  if (bestBid) {
    return finishAuctionWin(board, bestBid.playerId, bestBid.sun, events, meta);
  }
  return finishAllPass(board, mode.trigger, events, meta);
}

function finalizeDisasterResolution(board: Board, events: GameEvent[]): ApplyResult {
  const mode = board.gameMode;
  if (mode.mode !== "resolve_disasters") throw new Error("Not resolving disasters");

  const allResolved = [...mode.resolved];
  const winnerId = mode.auctionWinnerId;
  const winningSun = mode.auctionWinningSun;

  if (mode.context === "auction" && winnerId !== undefined && winningSun !== undefined) {
    const originalTiles = board.players[winnerId].tiles;
    const acquired = mode.pool.slice(originalTiles.length);
    const players = board.players.map((p, id) =>
      id === winnerId ? { ...p, tiles: [...mode.pool] } : p,
    );
    let next = exchangeSun({ ...board, players }, winnerId, winningSun);
    next = { ...next, auctionTrack: [], gameMode: { mode: "start_turn" } };
    next = advancePlayer({ ...next, currentPlayerId: winnerId }, true);

    if (allResolved.length > 0) {
      events = emit(events, { type: "disaster_resolved", playerId: winnerId, resolved: allResolved });
    }

    const epochCheck = checkEpochEnd(next, events);
    return epochCheck ?? { board: next, events };
  }

  // God context
  const playerId = board.currentPlayerId;
  const players = board.players.map((p, id) =>
    id === playerId ? { ...p, tiles: mode.pool } : p,
  );
  let next: Board = { ...board, players, gameMode: { mode: "start_turn" } };
  if (board.players[playerId].tiles.some((t) => t.kind === "god")) {
    // still has gods and can continue - check if can use more
    const canGod =
      next.players[playerId].tiles.some((t) => t.kind === "god") &&
      next.auctionTrack.some(isGoddable);
    if (canGod) {
      next = { ...next, gameMode: { mode: "using_god", usedAtLeastOne: true } };
      return { board: next, events };
    }
  }
  next = advancePlayer(next);
  const epochCheck = checkEpochEnd(next, events);
  return epochCheck ?? { board: next, events };
}

let auctionCounter = 0;

export function resetAuctionCounter(): void {
  auctionCounter = 0;
}

export function getLegalActions(board: Board, playerId: number): Action[] {
  const mode = board.gameMode;

  if (mode.mode === "game_over") return [];

  if (mode.mode === "epoch_scoring") {
    if (board.epoch < 3) return [{ type: "begin_new_epoch" }];
    return [];
  }

  if (mode.mode === "resolve_disasters") {
    const pid = mode.context === "auction" ? mode.auctionWinnerId! : board.currentPlayerId;
    if (playerId !== pid) return [];
    const disaster = mode.pending[0];
    const related = filterForDisaster(mode.pool, disaster);
    if (related.length === 0) return [];
    if (mode.firstPick) {
      const secondOptions = related.filter((t) => t !== mode.firstPick);
      if (secondOptions.length === 0) return [];
      return secondOptions.map((t) => ({ type: "discard_for_disaster", tile: t }));
    }
    return related.map((t) => ({ type: "discard_for_disaster", tile: t }));
  }

  if (mode.mode === "in_auction") {
    const current = mode.order[0];
    if (playerId !== current) return [];
    const player = board.players[playerId];
    const minBid = mode.currentBid?.sun;
    const legalSuns = faceUpSunsBeating(player, minBid);
    const actions: Action[] = legalSuns.map((sun) => ({ type: "bid", sun }));

    const isLast = mode.order.length === 1;
    const mayPass =
      !(isLast && !mode.currentBid && mode.trigger === "invoke_ra_voluntary");

    if (mayPass) actions.push({ type: "pass" });
    return actions;
  }

  if (mode.mode === "using_god") {
    if (playerId !== board.currentPlayerId) return [];
    const actions: Action[] = [];
    for (let i = 0; i < board.auctionTrack.length; i++) {
      if (isGoddable(board.auctionTrack[i])) actions.push({ type: "god_take", tileIndex: i });
    }
    if (mode.usedAtLeastOne) actions.push({ type: "finish_gods" });
    return actions;
  }

  if (mode.mode === "start_turn") {
    if (playerId !== board.currentPlayerId) return [];
    if (!isStillInPlay(board, playerId)) return [];

    const actions: Action[] = [];
    if (!auctionTrackFull(board)) actions.push({ type: "draw_tile" });

    const trigger: AuctionTrigger = auctionTrackFull(board)
      ? "invoke_ra_track_full"
      : "invoke_ra_voluntary";
    actions.push({ type: "invoke_ra" });

    const hasGod = board.players[playerId].tiles.some((t) => t.kind === "god");
    const hasGoddable = board.auctionTrack.some(isGoddable);
    if (hasGod && hasGoddable) actions.push({ type: "enter_god_mode" });

    return actions;
  }

  return [];
}

function tilesEqualSimple(a: StoreableTile, b: StoreableTile): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "civilization" && b.kind === "civilization") return a.civilization === b.civilization;
  if (a.kind === "monument" && b.kind === "monument") return a.monument === b.monument;
  return true;
}

function filterForDisaster(pool: StoreableTile[], disaster: import("./types.ts").DisasterType): StoreableTile[] {
  switch (disaster) {
    case "funeral":
      return pool.filter((t) => t.kind === "pharaoh");
    case "drought": {
      const floods = pool.filter((t) => t.kind === "flood");
      const niles = pool.filter((t) => t.kind === "nile");
      return [...floods, ...niles];
    }
    case "war":
      return pool.filter((t) => t.kind === "civilization");
    case "earthquake":
      return pool.filter((t) => t.kind === "monument");
  }
}

export function applyAction(board: Board, playerId: number, action: Action): ApplyResult {
  let events: GameEvent[] = [];
  const mode = board.gameMode;

  if (action.type === "begin_new_epoch") {
    if (mode.mode !== "epoch_scoring") throw new Error("Cannot begin epoch");
    const nextEpoch = (board.epoch + 1) as 1 | 2 | 3;
    const nextPlayer = highestSunPlayerId(board.players);
    return {
      board: {
        ...board,
        epoch: nextEpoch,
        sunBoatPosition: 0,
        currentPlayerId: nextPlayer,
        raPlayerId: nextPlayer,
        gameMode: { mode: "start_turn" },
      },
      events,
    };
  }

  if (action.type === "draw_tile") {
    if (mode.mode !== "start_turn" || playerId !== board.currentPlayerId) {
      throw new Error("Illegal draw");
    }
    if (board.deck.length === 0) throw new Error("Deck empty");
    const [tile, ...rest] = board.deck;
    let next: Board = { ...board, deck: rest, raPlayerId: playerId };

    if (tile.type === "ra") {
      next = { ...next, sunBoatPosition: next.sunBoatPosition + 1 };
      events = emit(events, { type: "tile_drawn", playerId, tile: tileId(tile), wasRa: true });

      if (sunBoatAtEnd(next)) {
        events = emit(events, { type: "epoch_end_trigger", reason: "sun_boat_full" });
        next = { ...next, auctionTrack: [] };
        return endEpochScoring(next, events);
      }

      auctionCounter++;
      const idx = auctionCounter;
      events = emit(events, {
        type: "auction_started",
        auctionIndex: idx,
        trigger: "ra_tile_drawn",
        raPlayerId: playerId,
        lotTiles: next.auctionTrack.map(tileId),
        centerSunBefore: next.centerSun,
      });
      return { board: startAuction(next, "ra_tile_drawn", idx), events };
    }

    next = {
      ...next,
      auctionTrack: [...next.auctionTrack, tile],
      currentPlayerId: advancePlayer(next).currentPlayerId,
    };
    events = emit(events, { type: "tile_drawn", playerId, tile: tileId(tile), wasRa: false });
    const epochCheck = checkEpochEnd(next, events);
    return epochCheck ?? { board: next, events };
  }

  if (action.type === "invoke_ra") {
    if (mode.mode !== "start_turn" || playerId !== board.currentPlayerId) {
      throw new Error("Illegal invoke");
    }
    const trigger: AuctionTrigger = auctionTrackFull(board)
      ? "invoke_ra_track_full"
      : "invoke_ra_voluntary";
    let next = { ...board, raPlayerId: playerId };
    auctionCounter++;
    events = emit(events, {
      type: "auction_started",
      auctionIndex: auctionCounter,
      trigger,
      raPlayerId: playerId,
      lotTiles: next.auctionTrack.map(tileId),
      centerSunBefore: next.centerSun,
    });
    return { board: startAuction(next, trigger, auctionCounter), events };
  }

  if (action.type === "enter_god_mode") {
    return {
      board: { ...board, gameMode: { mode: "using_god", usedAtLeastOne: false } },
      events,
    };
  }

  if (action.type === "god_take") {
    if (mode.mode !== "using_god") throw new Error("Not in god mode");
    if (playerId !== board.currentPlayerId) throw new Error("Not your turn");
    const tile = board.auctionTrack[action.tileIndex];
    if (!tile || !isGoddable(tile)) throw new Error("Invalid god take");

    const player = board.players[playerId];
    if (!player.tiles.some((t) => t.kind === "god")) throw new Error("No god tile");

    const newTrack = board.auctionTrack.filter((_, i) => i !== action.tileIndex);
    let pool = [...player.tiles];
    const godIdx = pool.findIndex((t) => t.kind === "god");
    if (godIdx < 0) throw new Error("No god tile");
    pool = pool.filter((_, i) => i !== godIdx);
    const taken = storeableFromTile(tile);

    let next: Board = {
      ...board,
      auctionTrack: newTrack,
      players: board.players.map((p, id) => (id === playerId ? { ...p, tiles: pool } : p)),
      gameMode: { mode: "using_god", usedAtLeastOne: true },
    };

    if (tile.type === "disaster") {
      const disasters = [tile.disaster];
      const fullPool = pool;
      const { pool: rem, resolved, pending } = tryAutoResolveAll(fullPool, disasters);
      if (pending.length > 0) {
        return {
          board: {
            ...next,
            gameMode: {
              mode: "resolve_disasters",
              context: "god",
              pool: rem,
              resolved,
              pending,
            },
          },
          events: emit(events, { type: "god_spent", playerId, takenTile: tileId(tile) }),
        };
      }
      pool = rem;
    } else if (taken) {
      pool = [...pool, taken];
    }

    next = {
      ...next,
      players: next.players.map((p, id) => (id === playerId ? { ...p, tiles: pool } : p)),
    };

    events = emit(events, { type: "god_spent", playerId, takenTile: tileId(tile) });

    const canContinue =
      next.players[playerId].tiles.some((t) => t.kind === "god") &&
      next.auctionTrack.some(isGoddable);
    if (!canContinue) {
      next = { ...next, gameMode: { mode: "start_turn" } };
      next = advancePlayer(next);
    }

    const epochCheck = checkEpochEnd(next, events);
    return epochCheck ?? { board: next, events };
  }

  if (action.type === "finish_gods") {
    let next: Board = { ...board, gameMode: { mode: "start_turn" } };
    next = advancePlayer(next);
    const epochCheck = checkEpochEnd(next, events);
    return epochCheck ?? { board: next, events };
  }

  if (action.type === "bid" || action.type === "pass") {
    if (mode.mode !== "in_auction") throw new Error("Not in auction");
    const current = mode.order[0];
    if (playerId !== current) throw new Error("Not your bid turn");

    if (action.type === "bid") {
      const legal = faceUpSunsBeating(board.players[playerId], mode.currentBid?.sun);
      if (!legal.includes(action.sun)) throw new Error("Illegal bid");
      const newBids = [...mode.bids, { playerId, sun: action.sun }];
      const remaining = mode.order.slice(1).filter((id) => {
        const p = board.players[id];
        return faceUpSunsBeating(p, action.sun).length > 0;
      });

      if (remaining.length === 0) {
        return completeAuction(
          board,
          { playerId, sun: action.sun },
          newBids,
          mode.passes,
          mode.auctionIndex,
          events,
        );
      }

      return {
        board: {
          ...board,
          gameMode: {
            ...mode,
            order: remaining,
            currentBid: { playerId, sun: action.sun },
            bids: newBids,
          },
        },
        events,
      };
    }

    const newPasses = [...mode.passes, playerId];
    const remaining = mode.order.slice(1).filter((id) => {
      const p = board.players[id];
      const minBid = mode.currentBid?.sun;
      return faceUpSunsBeating(p, minBid).length > 0;
    });

    if (remaining.length === 0) {
      return completeAuction(
        board,
        mode.currentBid ?? null,
        mode.bids,
        newPasses,
        mode.auctionIndex,
        events,
      );
    }

    return {
      board: {
        ...board,
        gameMode: { ...mode, order: remaining, passes: newPasses },
      },
      events,
    };
  }

  if (action.type === "discard_for_disaster") {
    if (mode.mode !== "resolve_disasters") throw new Error("Not resolving disasters");
    const disaster = mode.pending[0];
    const related = filterForDisaster(mode.pool, disaster);
    if (!related.some((t) => tilesEqualSimple(t, action.tile))) {
      throw new Error("Invalid discard");
    }

    if (!mode.firstPick) {
      const related = filterForDisaster(mode.pool, disaster);
      if (related.length === 1) {
        const discarded = [action.tile];
        const pool = removeTiles(mode.pool, discarded);
        const resolved = [...mode.resolved, { disaster, discarded }];
        const pending = mode.pending.slice(1);
        if (pending.length > 0) {
          const { pool: p2, resolved: r2, pending: pnd } = tryAutoResolveAll(pool, pending);
          if (pnd.length > 0) {
            return {
              board: {
                ...board,
                gameMode: { ...mode, pool: p2, resolved: [...resolved, ...r2], pending: pnd, firstPick: undefined },
              },
              events,
            };
          }
          return finalizeDisasterResolution(
            { ...board, gameMode: { ...mode, pool: p2, resolved: [...resolved, ...r2], pending: [], firstPick: undefined } },
            events,
          );
        }
        return finalizeDisasterResolution(
          { ...board, gameMode: { ...mode, pool, resolved, pending: [], firstPick: undefined } },
          events,
        );
      }
      return {
        board: { ...board, gameMode: { ...mode, firstPick: action.tile } },
        events,
      };
    }

    const discarded = [mode.firstPick, action.tile];
    const pool = removeTiles(mode.pool, discarded);
    const resolved = [...mode.resolved, { disaster, discarded }];
    const pending = mode.pending.slice(1);

    if (pending.length > 0) {
      const { pool: p2, resolved: r2, pending: pnd } = tryAutoResolveAll(pool, pending);
      if (pnd.length > 0) {
        return {
          board: {
            ...board,
            gameMode: {
              ...mode,
              pool: p2,
              resolved: [...resolved, ...r2],
              pending: pnd,
              firstPick: undefined,
            },
          },
          events,
        };
      }
      return finalizeDisasterResolution(
        {
          ...board,
          gameMode: {
            ...mode,
            pool: p2,
            resolved: [...resolved, ...r2],
            pending: [],
            firstPick: undefined,
          },
        },
        events,
      );
    }

    return finalizeDisasterResolution(
      {
        ...board,
        gameMode: { ...mode, pool, resolved, pending: [], firstPick: undefined },
      },
      events,
    );
  }

  throw new Error(`Unknown action: ${(action as Action).type}`);
}

/** Auto-resolve disaster dead-ends and stale turn pointers (e.g. all suns spent). */
export function autoAdvanceBoard(board: Board, priorEvents: GameEvent[] = []): ApplyResult {
  let events = priorEvents;
  let next = board;

  for (let i = 0; i < 50; i++) {
    const r = advanceIfStuck(next);
    next = r.board;
    events = emit(events, ...r.events);
    if (r.events.length === 0) break;
  }

  if (next.gameMode.mode === "start_turn" && !isStillInPlay(next, next.currentPlayerId)) {
    const epochCheck = checkEpochEnd(next, events);
    if (epochCheck) return epochCheck;
  }

  return { board: next, events };
}

/** Player view for bots — opponents' face-down sun values are public (seen during auctions). */
export function advanceIfStuck(board: Board): ApplyResult {
  const mode = board.gameMode;
  if (mode.mode !== "resolve_disasters") return { board, events: [] };

  const disaster = mode.pending[0];
  const related = filterForDisaster(mode.pool, disaster);

  if (mode.firstPick) {
    const second = related.filter((t) => t !== mode.firstPick);
    if (second.length === 0) {
      const discarded = [mode.firstPick];
      const pool = removeTiles(mode.pool, discarded);
      const resolved = [...mode.resolved, { disaster, discarded }];
      const pending = mode.pending.slice(1);
      if (pending.length > 0) {
        const { pool: p2, resolved: r2, pending: pnd } = tryAutoResolveAll(pool, pending);
        if (pnd.length > 0) {
          return {
            board: {
              ...board,
              gameMode: { ...mode, pool: p2, resolved: [...resolved, ...r2], pending: pnd, firstPick: undefined },
            },
            events: [],
          };
        }
        return finalizeDisasterResolution(
          { ...board, gameMode: { ...mode, pool: p2, resolved: [...resolved, ...r2], pending: [], firstPick: undefined } },
          [],
        );
      }
      return finalizeDisasterResolution(
        { ...board, gameMode: { ...mode, pool, resolved, pending: [], firstPick: undefined } },
        [],
      );
    }
  }

  if (related.length === 0) {
    const resolved = [...mode.resolved, { disaster, discarded: [] as StoreableTile[] }];
    const pending = mode.pending.slice(1);
    if (pending.length > 0) {
      const { pool, resolved: r2, pending: pnd } = tryAutoResolveAll(mode.pool, pending);
      if (pnd.length > 0) {
        return {
          board: {
            ...board,
            gameMode: { ...mode, pool, resolved: [...resolved, ...r2], pending: pnd, firstPick: undefined },
          },
          events: [],
        };
      }
      return finalizeDisasterResolution(
        { ...board, gameMode: { ...mode, pool, resolved: [...resolved, ...r2], pending: [], firstPick: undefined } },
        [],
      );
    }
    return finalizeDisasterResolution(
      { ...board, gameMode: { ...mode, resolved, pending: [], firstPick: undefined } },
      [],
    );
  }

  return { board, events: [] };
}

export function playerView(board: Board, playerId: number) {
  return {
    self: board.players[playerId],
    opponents: board.players.map((p, id) =>
      id === playerId
        ? null
        : {
            id,
            faceUpSuns: [...p.faceUpSuns],
            faceDownSuns: [...p.faceDownSuns],
            tileCount: p.tiles.length,
            score: p.score,
          },
    ).filter(Boolean),
    auctionTrack: board.auctionTrack,
    centerSun: board.centerSun,
    sunBoatPosition: board.sunBoatPosition,
    epoch: board.epoch,
    currentPlayerId: board.currentPlayerId,
    gameMode: board.gameMode,
    deckRemaining: board.deck.length,
    playerId,
  };
}
