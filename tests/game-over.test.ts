import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  applyAction,
  autoAdvanceBoard,
  createBoard,
  resetAuctionCounter,
} from "../src/engine/index.ts";
import type { Board } from "../src/engine/types.ts";
import {
  advanceAfterHumanAction,
  advanceBotsUntilHuman,
  allPlayersWaiting,
  legalActionsForAllPlayers,
} from "../src/server/room-flow.ts";
import type { BotStrategy } from "../src/bots/types.ts";

/** Reproduces human-ASEM auction #17: last sun spent in epoch 3 ends the game. */
function boardBeforeFinalAuction(): Board {
  resetAuctionCounter();
  const board = createBoard(2, "regression-final-auction", () => 0.5);
  return {
    ...board,
    epoch: 3,
    sunBoatPosition: 3,
    centerSun: 5,
    deck: board.deck.slice(0, 150),
    auctionTrack: [{ type: "storeable", tile: { kind: "flood" } }],
    raPlayerId: 0,
    currentPlayerId: 0,
    players: [
      {
        faceUpSuns: [1],
        faceDownSuns: [9, 7, 6],
        tiles: [
          { kind: "nile" },
          { kind: "nile" },
          { kind: "monument", monument: "sphinx" },
          { kind: "monument", monument: "temple" },
        ],
        score: 0,
      },
      {
        faceUpSuns: [],
        faceDownSuns: [8, 5, 4, 2],
        tiles: [
          { kind: "pharaoh" },
          { kind: "pharaoh" },
          { kind: "pharaoh" },
          { kind: "monument", monument: "pyramid" },
          { kind: "monument", monument: "obelisk" },
          { kind: "monument", monument: "statue" },
          { kind: "monument", monument: "shrine" },
          { kind: "monument", monument: "step_pyramid" },
        ],
        score: 0,
      },
    ],
    gameMode: {
      mode: "in_auction",
      trigger: "ra_tile_drawn",
      order: [0],
      raPlayerId: 0,
      auctionIndex: 17,
      bids: [],
      passes: [],
    },
  };
}

const bidLowestSun: BotStrategy = {
  name: "bid-lowest",
  chooseAction(_view, legal) {
    const bids = legal.filter((a) => a.type === "bid");
    if (bids.length === 0) return legal[0];
    return bids.reduce((min, a) => (a.sun < min.sun ? a : min));
  },
};

describe("game over regression", () => {
  test("spending the last sun in epoch 3 ends the game with scored events", () => {
    const board = boardBeforeFinalAuction();
    const result = applyAction(board, 0, { type: "bid", sun: 1 });

    expect(result.board.gameMode.mode).toBe("game_over");
    expect(result.events.some((e) => e.type === "epoch_scored")).toBe(true);
    expect(result.events.some((e) => e.type === "game_end")).toBe(true);

    const gameEnd = result.events.find((e) => e.type === "game_end");
    expect(gameEnd).toBeDefined();
    expect(gameEnd!.scores).toHaveLength(2);
    expect(gameEnd!.winnerId).toBe(
      gameEnd!.scores.indexOf(Math.max(...gameEnd!.scores)),
    );
  });

  test("game_over leaves every player with no legal actions", () => {
    const board = boardBeforeFinalAuction();
    const { board: finished } = applyAction(board, 0, { type: "bid", sun: 1 });

    expect(finished.gameMode.mode).toBe("game_over");
    expect(allPlayersWaiting(finished)).toBe(true);
    expect(legalActionsForAllPlayers(finished)).toEqual([[], []]);
  });

  test("autoAdvanceBoard does not leave a stale start_turn when everyone is out of suns", () => {
    const board = boardBeforeFinalAuction();
    const applied = applyAction(board, 0, { type: "bid", sun: 1 });
    const advanced = autoAdvanceBoard(applied.board, applied.events);

    expect(advanced.board.gameMode.mode).toBe("game_over");
    expect(advanced.events.some((e) => e.type === "game_end")).toBe(true);
  });
});

describe("room flow", () => {
  test("advanceAfterHumanAction reports gameOver for the final bid", () => {
    const board = boardBeforeFinalAuction();
    const result = advanceAfterHumanAction(
      board,
      0,
      { type: "bid", sun: 1 },
      new Set(),
      bidLowestSun,
    );

    expect(result.gameOver).toBe(true);
    expect(result.board.gameMode.mode).toBe("game_over");
    expect(result.events.some((e) => e.type === "game_end")).toBe(true);
  });

  test("advanceBotsUntilHuman reports gameOver when a bot spends the last sun", () => {
    resetAuctionCounter();
    const base = createBoard(2, "bot-finishes", () => 0.5);
    const board: Board = {
      ...base,
      epoch: 3,
      centerSun: 3,
      auctionTrack: [{ type: "storeable", tile: { kind: "gold" } }],
      raPlayerId: 1,
      players: [
        { faceUpSuns: [], faceDownSuns: [9, 6], tiles: [], score: 0 },
        { faceUpSuns: [2], faceDownSuns: [8, 5], tiles: [], score: 0 },
      ],
      gameMode: {
        mode: "in_auction",
        trigger: "ra_tile_drawn",
        order: [1],
        raPlayerId: 1,
        auctionIndex: 1,
        bids: [],
        passes: [],
      },
    };

    const result = advanceBotsUntilHuman(board, [], new Set([1]), bidLowestSun);

    expect(result.gameOver).toBe(true);
    expect(result.board.gameMode.mode).toBe("game_over");
    expect(result.events.some((e) => e.type === "game_end")).toBe(true);
  });

  test("advanceAfterHumanAction does not report gameOver mid-game", () => {
    resetAuctionCounter();
    const base = createBoard(2, "mid-game", () => 0.5);
    const board: Board = {
      ...base,
      currentPlayerId: 0,
      raPlayerId: 0,
      players: [
        { faceUpSuns: [8, 5], faceDownSuns: [], tiles: [], score: 0 },
        { faceUpSuns: [7, 4], faceDownSuns: [], tiles: [], score: 0 },
      ],
      gameMode: { mode: "start_turn" },
    };

    const result = advanceAfterHumanAction(board, 0, { type: "invoke_ra" }, new Set(), bidLowestSun);

    expect(result.gameOver).toBe(false);
    expect(result.board.gameMode.mode).toBe("in_auction");
  });
});

describe("client game-over display", () => {
  test("renderState handles game_over instead of showing a waiting state", () => {
    const appJs = readFileSync(join(import.meta.dir, "../public/app.js"), "utf8");

    expect(appJs).toContain('mode === "game_over"');
    expect(appJs).toContain("Game over!");
    expect(appJs).toContain("Game complete");
    expect(appJs).toContain('mode === "game_over" ? [] : (msg.legal ?? [])');
  });
});
