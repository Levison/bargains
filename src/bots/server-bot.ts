import { autoAdvanceBoard, applyAction, getLegalActions, playerView } from "../engine/index.ts";
import type { Action, Board } from "../engine/types.ts";
import { randomStrategy } from "./random.ts";
import type { BotStrategy } from "./types.ts";

function activePlayerId(board: Board): number {
  const mode = board.gameMode;
  if (mode.mode === "in_auction") return mode.order[0];
  if (mode.mode === "resolve_disasters") {
    return mode.context === "auction" ? mode.auctionWinnerId! : board.currentPlayerId;
  }
  if (mode.mode === "epoch_scoring") return 0;
  return board.currentPlayerId;
}

export function chooseForBot(
  board: Board,
  playerId: number,
  strategy: BotStrategy,
): Action {
  const legal = getLegalActions(board, playerId);

  if (legal.length === 0 && board.gameMode.mode === "epoch_scoring" && board.epoch < 3) {
    return { type: "begin_new_epoch" };
  }

  if (legal.length === 0) {
    throw new Error(`No legal actions for bot ${playerId} in mode ${board.gameMode.mode}`);
  }

  if (board.gameMode.mode === "resolve_disasters") {
    const discard = legal.find((a) => a.type === "discard_for_disaster");
    if (discard) return discard;
  }

  return strategy.chooseAction(playerView(board, playerId), legal);
}

export function runBotTurns(
  board: Board,
  botIds: Set<number>,
  strategy: BotStrategy = randomStrategy(),
): { board: Board; events: import("../log/types.ts").GameEvent[] } {
  const events: import("../log/types.ts").GameEvent[] = [];
  let steps = 0;

  while (steps < 500) {
    steps++;
    const stuck = autoAdvanceBoard(board);
    board = stuck.board;
    events.push(...stuck.events);
    if (board.gameMode.mode === "game_over") break;

    const pid = activePlayerId(board);
    if (!botIds.has(pid)) break;

    const action = chooseForBot(board, pid, strategy);
    const result = applyAction(board, pid, action);
    board = result.board;
    events.push(...result.events);

    if (board.gameMode.mode === "epoch_scoring" && board.epoch < 3) {
      const next = applyAction(board, 0, { type: "begin_new_epoch" });
      board = next.board;
      events.push(...next.events);
    }
  }

  return { board, events };
}
