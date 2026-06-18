import { describe, expect, test } from "bun:test";
import {
  applyAction,
  autoAdvanceBoard,
  createBoard,
  getLegalActions,
  resetAuctionCounter,
} from "../src/engine/index.ts";
import { tryAutoResolveAll } from "../src/engine/disasters.ts";
import { scoreEpochForPlayer } from "../src/engine/scoring.ts";
import { buildTileBag } from "../src/engine/tiles.ts";
import { GameLogWriter, parseJSONL, auctionsToCSV } from "../src/log/game-log.ts";
import { runSimulation } from "../src/bots/runner.ts";

describe("tile bag", () => {
  test("has 180 tiles", () => {
    expect(buildTileBag().length).toBe(180);
  });
});

describe("disasters", () => {
  test("auto-resolves funeral with one pharaoh", () => {
    const r = tryAutoResolveAll([{ kind: "pharaoh" }], ["funeral"]);
    expect(r.pending).toEqual([]);
    expect(r.resolved[0].discarded).toHaveLength(1);
  });

  test("war needs choice with 3+ civs", () => {
    const hand = [
      { kind: "civilization" as const, civilization: "art" as const },
      { kind: "civilization" as const, civilization: "religion" as const },
      { kind: "civilization" as const, civilization: "writing" as const },
    ];
    const r = tryAutoResolveAll(hand, ["war"]);
    expect(r.pending).toEqual(["war"]);
  });

  test("drought discards floods first when auto", () => {
    const r = tryAutoResolveAll(
      [{ kind: "nile" }, { kind: "flood" }],
      ["drought"],
    );
    expect(r.pending).toEqual([]);
    expect(r.resolved[0].discarded).toEqual([{ kind: "flood" }, { kind: "nile" }]);
  });

  test("funeral with 3+ pharaohs offers a second discard after first pick", () => {
    const p1 = { kind: "pharaoh" as const };
    const p2 = { kind: "pharaoh" as const };
    const p3 = { kind: "pharaoh" as const };
    let board = createBoard(2, "funeral-test", () => 0.5);
    board = {
      ...board,
      players: [
        { faceUpSuns: [5], faceDownSuns: [], tiles: [p1, p2, p3], score: 0 },
        { faceUpSuns: [4], faceDownSuns: [], tiles: [], score: 0 },
      ],
      gameMode: {
        mode: "resolve_disasters",
        context: "auction",
        auctionWinnerId: 0,
        auctionWinningSun: 3,
        pool: [p1, p2, p3],
        resolved: [],
        pending: ["funeral"],
      },
    };

    const first = getLegalActions(board, 0)[0];
    expect(first.type).toBe("discard_for_disaster");
    board = applyAction(board, 0, first).board;
    const secondLegal = getLegalActions(board, 0);
    expect(secondLegal.length).toBe(2);
    board = applyAction(board, 0, secondLegal[0]).board;
    expect(board.gameMode.mode).toBe("start_turn");
  });
});

describe("scoring", () => {
  test("monument example from rules", () => {
    const player = {
      faceUpSuns: [],
      faceDownSuns: [],
      score: 0,
      tiles: [
        ...Array(4).fill({ kind: "monument" as const, monument: "pyramid" as const }),
        ...Array(3).fill({ kind: "monument" as const, monument: "temple" as const }),
        ...Array(2).fill({ kind: "monument" as const, monument: "statue" as const }),
        { kind: "monument" as const, monument: "sphinx" as const },
        { kind: "civilization" as const, civilization: "art" as const },
        { kind: "civilization" as const, civilization: "religion" as const },
        { kind: "civilization" as const, civilization: "writing" as const },
      ],
    };
    const result = scoreEpochForPlayer(player, [player], true);
    expect(result.lines.some((l) => l.includes("19 for Monuments"))).toBe(true);
  });
});

describe("auction pass rules", () => {
  test("voluntary invoke: ra player cannot pass when last with no bids", () => {
    resetAuctionCounter();
    let board = createBoard(2, "test", () => 0.5);
    board = {
      ...board,
      currentPlayerId: 0,
      raPlayerId: 0,
      players: [
        { faceUpSuns: [8], faceDownSuns: [], tiles: [], score: 0 },
        { faceUpSuns: [7], faceDownSuns: [], tiles: [], score: 0 },
      ],
      gameMode: {
        mode: "in_auction",
        trigger: "invoke_ra_voluntary",
        order: [1, 0],
        raPlayerId: 0,
        auctionIndex: 1,
        bids: [],
        passes: [],
      },
    };

    let legal = getLegalActions(board, 1);
    expect(legal.some((a) => a.type === "pass")).toBe(true);
    board = applyAction(board, 1, { type: "pass" }).board;
    legal = getLegalActions(board, 0);
    expect(legal.some((a) => a.type === "pass")).toBe(false);
    expect(legal.some((a) => a.type === "bid")).toBe(true);
  });

  test("ra tile drawn: all may pass and tiles remain", () => {
    resetAuctionCounter();
    let board = createBoard(2, "test2", () => 0.5);
    const tile = { type: "storeable" as const, tile: { kind: "gold" as const } };
    board = {
      ...board,
      auctionTrack: [tile],
      gameMode: {
        mode: "in_auction",
        trigger: "ra_tile_drawn",
        order: [1, 0],
        raPlayerId: 0,
        auctionIndex: 1,
        bids: [],
        passes: [],
      },
    };
    board = applyAction(board, 1, { type: "pass" }).board;
    const result = applyAction(board, 0, { type: "pass" });
    expect(result.board.auctionTrack).toHaveLength(1);
    const auction = result.events.find((e) => e.type === "auction_resolved");
    expect(auction?.outcome).toBe("all_pass_tiles_remain");
  });
});

describe("epoch end", () => {
  test("autoAdvanceBoard ends epoch 3 when all suns are face-down", () => {
    let board = createBoard(3, "epoch-end", () => 0.5);
    board = {
      ...board,
      epoch: 3,
      players: board.players.map((p) => ({
        ...p,
        faceUpSuns: [],
        faceDownSuns: [9, 6, 3, 1],
        tiles: [],
      })),
      currentPlayerId: 0,
      gameMode: { mode: "start_turn" },
    };
    const result = autoAdvanceBoard(board);
    expect(result.board.gameMode.mode).toBe("game_over");
  });
});

describe("game log", () => {
  test("jsonl round trip", () => {
    const writer = new GameLogWriter({
      gameId: "g1",
      playerCount: 2,
      startedAt: "2025-01-01",
      mode: "sim",
    });
    writer.append({ type: "tile_drawn", playerId: 0, tile: "gold", wasRa: false });
    const parsed = parseJSONL(writer.toJSONL());
    expect(parsed.metadata.gameId).toBe("g1");
    expect(parsed.events).toHaveLength(1);
  });

  test("csv export has header", () => {
    const log = {
      metadata: { gameId: "g1", playerCount: 2, startedAt: "", mode: "sim" as const },
      events: [],
    };
    expect(auctionsToCSV(log)).toContain("auctionIndex");
  });
});

describe("simulation", () => {
  test("completes a full game", () => {
    const log = runSimulation({
      playerCount: 2,
      strategies: ["random", "threshold"],
      seed: 12345,
    });
    expect(log.events.some((e) => e.type === "game_end")).toBe(true);
    expect(log.events.filter((e) => e.type === "auction_resolved").length).toBeGreaterThan(0);
  });
});
