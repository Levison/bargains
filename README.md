# Ra Auction Research Tool

Modern-rules Ra implementation for auction research: human multiplayer, bot simulations, structured JSONL/CSV export.

## Quick start

```bash
bun install
bun test
bun run sim -- --games 10 --players 3 --bots random,threshold,sun_conservation
bun run server
```

Open http://localhost:3000 — create a room, join from another tab, host starts the game.

## Project layout

- `RULES.md` — modern 25th Century rules spec
- `src/engine/` — pure TypeScript game engine
- `src/log/` — auction event schema, JSONL/CSV export
- `src/bots/` — random, threshold, sun_conservation strategies + sim runner
- `src/server/` — Bun WebSocket server
- `public/` — vanilla browser UI
- `sim.ts` — headless batch simulation CLI
- `output/` — generated logs (gitignored)

## Sim CLI

```
bun run sim -- --games 100 --players 4 --bots random,threshold,sun_conservation,sun_conservation --seed 42 --out output
```

## Research outputs

- **JSONL** — one metadata line + one event per line (`auction_resolved` records are the core dataset)
- **CSV** — flat auction table for spreadsheets

## Legal

Ra © Reiner Knizia / publishers. Hobby/research use only; no official artwork.
