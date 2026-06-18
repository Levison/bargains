import type { ServerWebSocket } from "bun";
import { join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { createBoard, getLegalActions, playerView, resetAuctionCounter } from "../engine/index.ts";
import type { Action, Board } from "../engine/types.ts";
import { GameLogWriter } from "../log/game-log.ts";
import { randomStrategy } from "../bots/random.ts";
import { advanceAfterHumanAction, advanceBotsUntilHuman } from "./room-flow.ts";

const PUBLIC_DIR = join(import.meta.dir, "../../public");

export interface ClientMessage {
  type: "create" | "join" | "start" | "action";
  roomCode?: string;
  playerName?: string;
  playerCount?: number;
  action?: Action;
}

export interface ServerMessage {
  type: "room" | "state" | "error" | "log" | "game_over" | "lobby";
  roomCode?: string;
  playerId?: number;
  host?: boolean;
  playerCount?: number;
  hostId?: number;
  lobbyPlayers?: { id: number; name: string }[];
  board?: ReturnType<typeof publicBoard>;
  legal?: Action[];
  message?: string;
  log?: string;
  winnerId?: number;
}

interface RoomPlayer {
  id: number;
  name: string;
  ws: ServerWebSocket<RoomSocketData> | null;
  isBot: boolean;
}

interface RoomSocketData {
  roomCode: string;
  playerId: number;
}

interface Room {
  code: string;
  hostId: number;
  playerCount: number;
  players: RoomPlayer[];
  board: Board | null;
  log: GameLogWriter | null;
  started: boolean;
}

const rooms = new Map<string, Room>();

function randomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? randomCode() : code;
}

function publicBoard(board: Board, viewerId: number, room: Room) {
  return {
    gameId: board.gameId,
    playerCount: board.playerCount,
    sunBoatPosition: board.sunBoatPosition,
    auctionTrack: board.auctionTrack,
    centerSun: board.centerSun,
    epoch: board.epoch,
    deckRemaining: board.deck.length,
    currentPlayerId: board.currentPlayerId,
    gameMode: board.gameMode,
    raPlayerId: board.raPlayerId,
    players: board.players.map((p, id) => ({
      id,
      name: room.players[id]?.name ?? `Player ${id + 1}`,
      score: p.score,
      faceUpSuns: p.faceUpSuns,
      faceDownCount: p.faceDownSuns.length,
      faceDownSuns: p.faceDownSuns,
      tiles: p.tiles,
    })),
    view: playerView(board, viewerId),
  };
}

function lobbySnapshot(room: Room) {
  return {
    roomCode: room.code,
    playerCount: room.playerCount,
    hostId: room.hostId,
    lobbyPlayers: room.players
      .filter((p) => !p.isBot)
      .map((p) => ({ id: p.id, name: p.name })),
  };
}

function sendRoomJoined(
  ws: ServerWebSocket<RoomSocketData>,
  room: Room,
  playerId: number,
  host: boolean,
): void {
  ws.send(
    JSON.stringify({
      type: "room",
      ...lobbySnapshot(room),
      playerId,
      host,
    }),
  );
}

function broadcastLobby(room: Room, message?: string): void {
  broadcast(room, {
    type: "lobby",
    ...lobbySnapshot(room),
    message,
  });
}

function broadcast(room: Room, msg: Omit<ServerMessage, "board" | "legal"> & { includeState?: boolean }) {
  for (const p of room.players) {
    if (!p.ws) continue;
    const payload: ServerMessage = { ...msg };
    if (msg.includeState && room.board) {
      payload.board = publicBoard(room.board, p.id, room);
      payload.legal = getLegalActions(room.board, p.id);
    }
    if (room.log) {
      payload.log = room.log.toJSONL();
    }
    p.ws.send(JSON.stringify(payload));
  }
}

function activePlayer(room: Room): number {
  if (!room.board) return 0;
  const mode = room.board.gameMode;
  if (mode.mode === "in_auction") return mode.order[0];
  if (mode.mode === "resolve_disasters") {
    return mode.context === "auction" ? mode.auctionWinnerId! : room.board.currentPlayerId;
  }
  return room.board.currentPlayerId;
}

function botIds(room: Room): Set<number> {
  return new Set(room.players.filter((p) => p.isBot).map((p) => p.id));
}

function broadcastGameOver(room: Room): void {
  if (!room.board || !room.log || room.board.gameMode.mode !== "game_over") return;
  void persistLog(room);
  broadcast(room, {
    type: "game_over",
    winnerId: room.board.gameMode.winnerId,
    log: room.log.toJSONL(),
    includeState: true,
  });
}

function runBotsUntilHuman(room: Room): boolean {
  if (!room.board || !room.log) return false;
  const bots = botIds(room);
  if (bots.size === 0) return false;

  try {
    const result = advanceBotsUntilHuman(room.board, [], bots, randomStrategy());
    room.board = result.board;
    room.log.append(...result.events);
    return result.gameOver;
  } catch (e) {
    console.error("Bot turn error:", e);
  }
  return false;
}

async function persistLog(room: Room) {
  if (!room.log || !room.board) return;
  await mkdir("output", { recursive: true });
  const path = join("output", `human_${room.code}_${Date.now()}.jsonl`);
  await writeFile(path, room.log.toJSONL());
}

export function handleMessage(ws: ServerWebSocket<RoomSocketData>, raw: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw);
  } catch {
    ws.send(JSON.stringify({ type: "error", message: "Invalid JSON" }));
    return;
  }

  if (msg.type === "create") {
    const code = randomCode();
    const count = msg.playerCount ?? 2;
    const room: Room = {
      code,
      hostId: 0,
      playerCount: count,
      players: [{ id: 0, name: msg.playerName ?? "Host", ws, isBot: false }],
      board: null,
      log: null,
      started: false,
    };
    rooms.set(code, room);
    ws.data = { roomCode: code, playerId: 0 };
    sendRoomJoined(ws, room, 0, true);
    return;
  }

  const room = rooms.get(msg.roomCode ?? ws.data?.roomCode ?? "");
  if (!room) {
    ws.send(JSON.stringify({ type: "error", message: "Room not found" }));
    return;
  }

  if (msg.type === "join") {
    if (room.started) {
      ws.send(JSON.stringify({ type: "error", message: "Game already started" }));
      return;
    }
    const id = room.players.length;
    if (id >= room.playerCount) {
      ws.send(JSON.stringify({ type: "error", message: "Room full" }));
      return;
    }
    room.players.push({ id, name: msg.playerName ?? `Player ${id + 1}`, ws, isBot: false });
    ws.data = { roomCode: room.code, playerId: id };
    sendRoomJoined(ws, room, id, false);
    broadcastLobby(room, `${msg.playerName ?? "Player"} joined`);
    return;
  }

  if (msg.type === "start") {
    if (ws.data.playerId !== room.hostId) {
      ws.send(JSON.stringify({ type: "error", message: "Only host can start" }));
      return;
    }

    // Fill empty seats with bots so solo testing works
    while (room.players.length < room.playerCount) {
      const id = room.players.length;
      room.players.push({
        id,
        name: `Bot ${id + 1}`,
        ws: null,
        isBot: true,
      });
    }

    if (room.players.length < 2) {
      ws.send(JSON.stringify({ type: "error", message: "Need at least 2 players" }));
      return;
    }

    resetAuctionCounter();
    const gameId = `human-${room.code}`;
    room.board = createBoard(room.players.length, gameId);
    room.log = new GameLogWriter({
      gameId,
      playerCount: room.players.length,
      startedAt: new Date().toISOString(),
      mode: "human",
    });
    room.started = true;

    if (runBotsUntilHuman(room)) {
      broadcastGameOver(room);
      return;
    }
    broadcast(room, { type: "state", includeState: true });
    return;
  }

  if (msg.type === "action") {
    if (!room.board || !room.log || !msg.action) {
      ws.send(JSON.stringify({ type: "error", message: "No active game" }));
      return;
    }
    const pid = ws.data.playerId;
    const expected = activePlayer(room);
    if (pid !== expected) {
      ws.send(JSON.stringify({ type: "error", message: `Not your turn (player ${expected})` }));
      return;
    }
    const legal = getLegalActions(room.board, pid);
    const actionKey = JSON.stringify(msg.action);
    if (!legal.some((a) => JSON.stringify(a) === actionKey)) {
      ws.send(JSON.stringify({ type: "error", message: "Illegal action" }));
      return;
    }

    try {
      const bots = botIds(room);
      const result = advanceAfterHumanAction(room.board, pid, msg.action, bots, randomStrategy());
      room.board = result.board;
      room.log.append(...result.events);

      if (result.gameOver) {
        broadcastGameOver(room);
        return;
      }

      broadcast(room, { type: "state", includeState: true });
    } catch (e) {
      ws.send(JSON.stringify({ type: "error", message: String(e) }));
    }
  }
}

export function handleClose(ws: ServerWebSocket<RoomSocketData>): void {
  const room = rooms.get(ws.data?.roomCode ?? "");
  if (!room) return;
  const p = room.players.find((pl) => pl.id === ws.data.playerId);
  if (p) p.ws = null;
}

const PORT = Number(process.env.PORT ?? 3000);

const server = Bun.serve<RoomSocketData>({
  port: PORT,
  fetch(req, server) {
    const url = new URL(req.url);

    if (req.headers.get("upgrade") === "websocket") {
      const success = server.upgrade(req, { data: { roomCode: "", playerId: -1 } });
      return success ? undefined : new Response("Upgrade failed", { status: 400 });
    }

    const filePath = (() => {
      if (url.pathname === "/" || url.pathname === "/index.html") {
        return join(PUBLIC_DIR, "index.html");
      }
      if (url.pathname === "/style.css") return join(PUBLIC_DIR, "style.css");
      if (url.pathname === "/app.js") return join(PUBLIC_DIR, "app.js");
      if (url.pathname === "/RULES.md") return join(import.meta.dir, "../../RULES.md");
      return null;
    })();

    if (filePath) {
      const file = Bun.file(filePath);
      const type =
        filePath.endsWith(".css") ? "text/css"
        : filePath.endsWith(".js") ? "application/javascript"
        : filePath.endsWith(".md") ? "text/markdown; charset=utf-8"
        : "text/html";
      return new Response(file, { headers: { "Content-Type": type } });
    }

    return new Response("Not found", { status: 404 });
  },
  websocket: {
    open(ws) {
      ws.send(JSON.stringify({ type: "state", message: "Connected" }));
    },
    message(ws, message) {
      handleMessage(ws, String(message));
    },
    close(ws) {
      handleClose(ws);
    },
  },
});

console.log(`Bargains server http://localhost:${server.port}`);
