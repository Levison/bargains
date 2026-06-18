import type { GameEvent, GameLog, GameLogMetadata, AuctionEvent } from "./types.ts";

export class GameLogWriter {
  private events: GameEvent[] = [];

  constructor(private metadata: GameLogMetadata) {}

  append(...events: GameEvent[]): void {
    this.events.push(...events);
  }

  getEvents(): GameEvent[] {
    return [...this.events];
  }

  toJSON(): GameLog {
    return { metadata: this.metadata, events: this.events };
  }

  toJSONL(): string {
    const lines = [
      JSON.stringify({ type: "metadata", ...this.metadata }),
      ...this.events.map((e) => JSON.stringify(e)),
    ];
    return lines.join("\n") + "\n";
  }

  auctionEvents(): AuctionEvent[] {
    return this.events
      .filter((e): e is Extract<GameEvent, { type: "auction_resolved" }> => e.type === "auction_resolved")
      .map(({ type: _, ...rest }) => rest);
  }
}

export function parseJSONL(content: string): GameLog {
  const lines = content.trim().split("\n").filter(Boolean);
  let metadata: GameLogMetadata | null = null;
  const events: GameEvent[] = [];

  for (const line of lines) {
    const obj = JSON.parse(line);
    if (obj.type === "metadata") {
      metadata = {
        gameId: obj.gameId,
        playerCount: obj.playerCount,
        strategies: obj.strategies,
        seed: obj.seed,
        startedAt: obj.startedAt,
        mode: obj.mode,
      };
    } else {
      events.push(obj as GameEvent);
    }
  }

  if (!metadata) throw new Error("JSONL missing metadata line");
  return { metadata, events };
}

export function auctionsToCSV(log: GameLog): string {
  const auctions = log.events.filter(
    (e): e is Extract<GameEvent, { type: "auction_resolved" }> => e.type === "auction_resolved",
  );
  const header =
    "gameId,epoch,auctionIndex,trigger,raPlayerId,lotSize,centerSunBefore,centerSunAfter,outcome,winnerId,winningSun,bidCount,passCount,epochProgress,tilesRemaining";
  const rows = auctions.map((a) =>
    [
      a.gameId,
      a.epoch,
      a.auctionIndex,
      a.trigger,
      a.raPlayerId,
      a.lotTiles.length,
      a.centerSunBefore,
      a.centerSunAfter,
      a.outcome,
      a.winnerId ?? "",
      a.winningSun ?? "",
      a.bids.length,
      a.passes.length,
      a.epochProgress,
      a.tilesRemainingInBag,
    ].join(","),
  );
  return [header, ...rows].join("\n") + "\n";
}
