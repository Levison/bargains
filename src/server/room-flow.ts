import { applyAction, autoAdvanceBoard, getLegalActions } from "../engine/index.ts";
import { runBotTurns } from "../bots/server-bot.ts";
import type { BotStrategy } from "../bots/types.ts";
import type { Action, Board } from "../engine/types.ts";
import type { GameEvent } from "../log/types.ts";

export interface RoomAdvanceResult {
  board: Board;
  events: GameEvent[];
  gameOver: boolean;
}

export function advanceBotsUntilHuman(
  board: Board,
  priorEvents: GameEvent[],
  botIds: Set<number>,
  strategy: BotStrategy,
): RoomAdvanceResult {
  if (botIds.size === 0) {
    return { board, events: priorEvents, gameOver: false };
  }

  let events = priorEvents;
  const result = runBotTurns(board, botIds, strategy);
  const advanced = autoAdvanceBoard(result.board, result.events);
  let nextBoard = advanced.board;
  events = events.concat(advanced.events);

  if (nextBoard.gameMode.mode === "game_over") {
    return { board: nextBoard, events, gameOver: true };
  }

  if (nextBoard.gameMode.mode === "epoch_scoring" && nextBoard.epoch < 3) {
    const epochNext = applyAction(nextBoard, 0, { type: "begin_new_epoch" });
    nextBoard = epochNext.board;
    events = events.concat(epochNext.events);
    if (nextBoard.gameMode.mode === "game_over") {
      return { board: nextBoard, events, gameOver: true };
    }
    return advanceBotsUntilHuman(nextBoard, events, botIds, strategy);
  }

  return { board: nextBoard, events, gameOver: false };
}

export function advanceAfterHumanAction(
  board: Board,
  playerId: number,
  action: Action,
  botIds: Set<number>,
  strategy: BotStrategy,
): RoomAdvanceResult {
  const result = applyAction(board, playerId, action);
  const advanced = autoAdvanceBoard(result.board, result.events);
  let nextBoard = advanced.board;
  let events = advanced.events;

  if (nextBoard.gameMode.mode === "epoch_scoring" && nextBoard.epoch < 3) {
    const epochNext = applyAction(nextBoard, 0, { type: "begin_new_epoch" });
    nextBoard = epochNext.board;
    events = events.concat(epochNext.events);
  }

  if (nextBoard.gameMode.mode === "game_over") {
    return { board: nextBoard, events, gameOver: true };
  }

  const botAdvance = advanceBotsUntilHuman(nextBoard, events, botIds, strategy);
  return botAdvance;
}

export function legalActionsForAllPlayers(board: Board): Action[][] {
  return board.players.map((_, id) => getLegalActions(board, id));
}

export function allPlayersWaiting(board: Board): boolean {
  return legalActionsForAllPlayers(board).every((actions) => actions.length === 0);
}
