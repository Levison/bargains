# Bargains — Rules

Modern Ra rules (25th Century Games). Primary sources:

- [RulesPal rulebook](https://www.rulespal.com/ra/rulebook)
- [BGG file page](https://boardgamegeek.com/boardgame/12/ra/files) (official PDFs)
- [ra-haskell](https://github.com/nbogie/ra-haskell) — scoring math and auction state machine (classic Ra track behavior **not** used)

## Deltas from classic / ra-haskell

| Aspect | Modern (implement) | Classic (ra-haskell) |
|--------|-------------------|----------------------|
| Players | 2–5 | 3–5 (+ unofficial 2p) |
| Ra tile drawn | Discarded; Sun Boat advances | Placed on Ra track |
| Epoch ends | All suns face-down OR Sun Boat at track end | All suns used OR Ra track full |
| Starting score | 0 | 10 |
| Disaster | War (4×) replaces Unrest (4×) | Unrest |
| Auction rules | Identical | Identical |

## Components

- **180 auction tiles:** 30 Ra, 8 God, 25 Pharaoh, 25 Nile, 12 Flood, 25 Civilization (5×5), 5 Gold, 40 Monument (8×5), 10 Disaster (2 Funeral, 2 Drought, 4 War, 2 Earthquake)
- **16 sun disks** (numbered 1–16; subsets used by player count)
- **Auction track:** 8 spaces
- **Ra track (Sun Boat):** length varies by player count (2→6, 3→8, 4→9, 5→10 positions including start)

## Setup

1. Shuffle all tiles into bag.
2. Each player receives sun disks per player-count table (random group assignment).
3. Center board sun = **1**.
4. Player with highest sun disk starts epoch 1.
5. Each player starts with **0** points.

### Sun disk starting groups

| 2p (disks 1–9) | 3p (1–13) | 4p (1–13) | 5p (all) |
|----------------|-----------|-----------|----------|
| 9,6,5,2 | 13,8,5,2 | 13,6,2 | 16,7,2 |
| 8,7,4,3 | 12,9,6,3 | 12,7,3 | 15,8,3 |
| | 11,10,7,4 | 11,8,4 | 14,9,4 |
| | | 10,9,5 | 13,10,5 |
| | | | 12,11,6 |

## Turn actions

On your turn (must have ≥1 face-up sun), perform **exactly one**:

1. **Draw a tile** — cannot if auction track full. Non-Ra → leftmost auction space. Ra → discard, advance Sun Boat; if track end → epoch ends (no auction); else auction.
2. **Spend God tile(s)** — discard God(s), take one non-God tile from auction track per God. Resolve disasters immediately.
3. **Invoke Ra** — auction. If track was full, trigger type is `invoke_ra_track_full`.

Players with no face-up suns skip turns (play passes clockwise).

## Auctions

**Trigger:** Ra tile drawn, voluntary invoke, or invoke when track full.

**Order:** Player left of Ra player first, clockwise, Ra player last.

**Bidding:** First bid any face-up sun; each subsequent bid must be higher. One bid or pass per player in turn.

### Pass rules (critical)

| Trigger | All pass behavior | Ra player forced bid? |
|---------|-------------------|----------------------|
| Ra tile drawn | Tiles remain on track | No |
| Voluntary invoke | N/A if Ra player must bid when others all pass | Yes, if last and no prior bids |
| Track full invoke | Tiles discarded from game | No |

**Winner:** Highest bid takes all auction-track tiles + exchanges sun with center board sun (bid → face-down, center → face-up on board).

**After auction:** Play continues clockwise from Ra player. Resolve disasters before continuing.

## Disasters

On acquisition (auction or God spend), discard 2 matching tiles if able (1 if only 1, 0 if none). Then discard disaster.

| Disaster | Discard |
|----------|---------|
| Funeral | Pharaohs |
| Drought | Floods first, then Niles (2 total) |
| War | Civilization (any) |
| Earthquake | Monuments (any) |

## Epoch end

1. All players' suns face-down, **or**
2. Sun Boat reaches end of Ra track (no auction; discard auction-track tiles)

Then score, flip all suns face-up, advance epoch marker. Tiles on auction track discarded between epochs.

## Scoring (per epoch unless noted)

| Tile | Points | Persists? |
|------|--------|-----------|
| God (unspent) | 2 each | No |
| Pharaoh | +5 most, −2 fewest (ties share) | Yes |
| Nile + Flood | 1 each if ≥1 Flood | Nile yes, Flood no |
| Gold | 3 each | No |
| Civilization | 3→5, 4→10, 5→15 distinct; 0→−5 | No |
| Monument | Epoch 3 only: diversity + multiplicity | Yes |
| Suns | Epoch 3 only: +5 highest total, −5 lowest | — |

**Monument diversity:** 1 pt per type (1–6 types), 10 for 7, 15 for 8.

**Monument multiplicity:** 5/10/15 for groups of 3/4/5 identical.

Score cannot go below 0.

## Game end

After epoch 3 scoring. Highest total wins; tie → highest sun disk wins.
