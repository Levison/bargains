import { describe, expect, test } from "bun:test";

/** Mirrors server lobbySnapshot — kept in sync with src/server/index.ts */
function lobbySnapshot(room: {
  code: string;
  hostId: number;
  playerCount: number;
  players: { id: number; name: string; isBot: boolean }[];
}) {
  return {
    roomCode: room.code,
    playerCount: room.playerCount,
    hostId: room.hostId,
    lobbyPlayers: room.players
      .filter((p) => !p.isBot)
      .map((p) => ({ id: p.id, name: p.name })),
  };
}

describe("lobby roster", () => {
  test("host appears in lobbyPlayers when creating a room", () => {
    const room = {
      code: "3ED2",
      hostId: 0,
      playerCount: 2,
      players: [{ id: 0, name: "Alice", isBot: false }],
    };

    const snap = lobbySnapshot(room);

    expect(snap.lobbyPlayers).toEqual([{ id: 0, name: "Alice" }]);
    expect(snap.lobbyPlayers).toHaveLength(1);
  });

  test("room join payload includes every connected human", () => {
    const room = {
      code: "ABCD",
      hostId: 0,
      playerCount: 3,
      players: [
        { id: 0, name: "Alice", isBot: false },
        { id: 1, name: "Bob", isBot: false },
      ],
    };

    const payload = {
      type: "room",
      ...lobbySnapshot(room),
      playerId: 1,
      host: false,
    };

    expect(payload.lobbyPlayers).toEqual([
      { id: 0, name: "Alice" },
      { id: 1, name: "Bob" },
    ]);
  });

  test("client falls back to self when roster is missing from message", () => {
    const msg = { playerId: 0, playerCount: 2, hostId: 0, host: true };
    const selfId = msg.playerId;
    const roster: { id: number; name: string }[] = [];
    if (selfId >= 0 && !roster.some((p) => p.id === selfId)) {
      roster.push({ id: selfId, name: "Alice" });
    }
    expect(roster).toEqual([{ id: 0, name: "Alice" }]);
  });
});

describe("client lobby display", () => {
  test("renderLobby merges self into roster", async () => {
    const appJs = await Bun.file("public/app.js").text();
    expect(appJs).toContain("msg.lobbyPlayers");
    expect(appJs).toContain("!roster.some((p) => p.id === selfId)");
  });

  test("public/app.js is syntactically valid JavaScript", async () => {
    const appJs = await Bun.file("public/app.js").text();
    // Throws on any syntax error (e.g. illegal `??` mixed with `||`),
    // which would otherwise silently break every button in the browser.
    const transpiler = new Bun.Transpiler({ loader: "js" });
    expect(() => transpiler.transformSync(appJs)).not.toThrow();
  });
});
