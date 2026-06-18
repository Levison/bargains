import {
  applyAction,
  autoAdvanceBoard,
  createBoard,
  getLegalActions,
  playerView,
  resetAuctionCounter,
} from "../engine/index.ts";
import type { Action, Board } from "../engine/types.ts";
import { GameLogWriter } from "../log/game-log.ts";
import type { GameLog } from "../log/types.ts";
import { randomStrategy } from "./random.ts";
import { thresholdStrategy } from "./threshold.ts";
import { sunConservationStrategy } from "./sun-conservation.ts";
import type { BotStrategy } from "./types.ts";

export function strategyByName(name: string, rng: () => number): BotStrategy {
  switch (name) {
    case "random":
      return randomStrategy(rng);
    case "threshold":
      return thresholdStrategy;
    case "sun_conservation":
      return sunConservationStrategy;
    default:
      throw new Error(`Unknown strategy: ${name}`);
  }
}

export function mulberry32(seed: number): () => number {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chooseForBot(
  board: Board,
  playerId: number,
  strategy: BotStrategy,
  rng: () => number,
): Action {
  let legal = getLegalActions(board, playerId);

  if (legal.length === 0 && board.gameMode.mode === "resolve_disasters") {
    const mode = board.gameMode;
    const disaster = mode.pending[0];
    const related = mode.pool.filter((t) => {
      if (disaster === "funeral") return t.kind === "pharaoh";
      if (disaster === "war") return t.kind === "civilization";
      if (disaster === "earthquake") return t.kind === "monument";
      return t.kind === "flood" || t.kind === "nile";
    });
    if (related.length === 0) {
      // No tiles to lose — engine should auto-advance; pick any legal from winner re-check
      legal = getLegalActions(board, mode.context === "auction" ? mode.auctionWinnerId! : playerId);
    }
  }

  if (legal.length === 0) {
    if (board.gameMode.mode === "epoch_scoring" && board.epoch < 3) {
      return { type: "begin_new_epoch" };
    }
    throw new Error(`No legal actions for player ${playerId} in mode ${board.gameMode.mode}`);
  }

  if (board.gameMode.mode === "resolve_disasters") {
    const discard = legal.find((a) => a.type === "discard_for_disaster");
    if (discard) return discard;
  }

  return strategy.chooseAction(playerView(board, playerId), legal);
}

function activePlayerId(board: Board): number {
  const mode = board.gameMode;
  if (mode.mode === "in_auction") return mode.order[0];
  if (mode.mode === "resolve_disasters") {
    return mode.context === "auction" ? mode.auctionWinnerId! : board.currentPlayerId;
  }
  if (mode.mode === "epoch_scoring") return 0;
  return board.currentPlayerId;
}

export interface SimOptions {
  playerCount: number;
  strategies: string[];
  seed?: number;
  maxSteps?: number;
}

export function runSimulation(opts: SimOptions): GameLog {
  const rng = mulberry32(opts.seed ?? Date.now());
  const gameId = `sim-${opts.seed ?? Date.now()}`;
  resetAuctionCounter();

  const bots = opts.strategies.map((name, i) => ({
    id: i,
    strategy: strategyByName(name, rng),
  }));

  while (bots.length < opts.playerCount) {
    bots.push({ id: bots.length, strategy: randomStrategy(rng) });
  }

  let board = createBoard(opts.playerCount, gameId, rng);
  const log = new GameLogWriter({
    gameId,
    playerCount: opts.playerCount,
    strategies: bots.map((b) => b.strategy.name),
    seed: opts.seed,
    startedAt: new Date().toISOString(),
    mode: "sim",
  });

  const maxSteps = opts.maxSteps ?? 50000;
  let steps = 0;

  while (board.gameMode.mode !== "game_over" && steps < maxSteps) {
    steps++;

    const stuck = autoAdvanceBoard(board);
    board = stuck.board;
    log.append(...stuck.events);
    if (board.gameMode.mode === "game_over") break;

    const pid = activePlayerId(board);
    const strategy = bots[pid]?.strategy ?? randomStrategy(rng);
    const action = chooseForBot(board, pid, strategy, rng);
    const result = applyAction(board, pid, action);
    board = result.board;
    log.append(...result.events);

    if (board.gameMode.mode === "epoch_scoring" && board.epoch < 3) {
      const r = applyAction(board, 0, { type: "begin_new_epoch" });
      board = r.board;
      log.append(...r.events);
    }
  }

  if (board.gameMode.mode !== "game_over") {
    throw new Error(`Simulation did not complete in ${maxSteps} steps`);
  }

  return log.toJSON();
}

export function runBatch(opts: SimOptions & { games: number }): GameLog[] {
  const logs: GameLog[] = [];
  for (let i = 0; i < opts.games; i++) {
    const seed = (opts.seed ?? 1) + i;
    logs.push(runSimulation({ ...opts, seed }));
  }
  return logs;
}
