import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runBatch } from "./src/bots/runner.ts";
import { GameLogWriter } from "./src/log/game-log.ts";
import { auctionsToCSV } from "./src/log/game-log.ts";
import type { GameLog } from "./src/log/types.ts";

function parseArgs(): {
  games: number;
  players: number;
  bots: string[];
  seed: number;
  outDir: string;
} {
  const args = process.argv.slice(2);
  let games = 10;
  let players = 3;
  let bots = ["random", "threshold", "sun_conservation"];
  let seed = 42;
  let outDir = "output";

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--games") games = Number(args[++i]);
    else if (args[i] === "--players") players = Number(args[++i]);
    else if (args[i] === "--bots") bots = args[++i].split(",");
    else if (args[i] === "--seed") seed = Number(args[++i]);
    else if (args[i] === "--out") outDir = args[++i];
  }

  return { games, players, bots, seed, outDir };
}

async function main() {
  const { games, players, bots, seed, outDir } = parseArgs();
  console.log(`Running ${games} games, ${players} players, bots: ${bots.join(", ")}`);

  const logs = runBatch({ games, playerCount: players, strategies: bots, seed });
  await mkdir(outDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const jsonlPath = join(outDir, `sim_${timestamp}.jsonl`);
  const csvPath = join(outDir, `sim_${timestamp}_auctions.csv`);

  const allLines: string[] = [];
  const allAuctions: GameLog[] = [];

  for (const log of logs) {
    const writer = new GameLogWriter(log.metadata);
    writer.append(...log.events);
    allLines.push(writer.toJSONL().trim());
    allAuctions.push(log);
  }

  await writeFile(jsonlPath, allLines.join("\n") + "\n");
  const combined: GameLog = {
    metadata: logs[0].metadata,
    events: logs.flatMap((l) => l.events),
  };
  await writeFile(csvPath, auctionsToCSV(combined));

  const auctionCount = combined.events.filter((e) => e.type === "auction_resolved").length;
  console.log(`Wrote ${jsonlPath}`);
  console.log(`Wrote ${csvPath} (${auctionCount} auctions)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
