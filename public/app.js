const TILE_COLORS = {

  pharaoh: "#d4a017", god: "#7b4fbe", gold: "#f0c040", nile: "#2e6db4", flood: "#4ecdc4",

  ra: "#e8a838", funeral: "#c0392b", drought: "#c0392b", war: "#c0392b", earthquake: "#c0392b",

  art: "#5a9e5a", religion: "#4a8e4a", writing: "#3a7e3a", agriculture: "#6aae6a", astronomy: "#2a6e2a",

  sphinx: "#8b6914", pyramid: "#9b7924", obelisk: "#ab8934", statue: "#bb9944",

  mortuary: "#cba954", shrine: "#dbb964", temple: "#ebc974", step_pyramid: "#fbd984",

};



const TILE_NAMES = {

  pharaoh: "Pharaoh", god: "God", gold: "Gold", nile: "Nile", flood: "Flood",

  ra: "Ra", funeral: "Funeral", drought: "Drought", war: "War", earthquake: "Earthquake",

  art: "Art", religion: "Religion", writing: "Writing", agriculture: "Agriculture", astronomy: "Astronomy",

  sphinx: "Sphinx", pyramid: "Pyramid", obelisk: "Obelisk", statue: "Statue",

  mortuary: "Mortuary", shrine: "Shrine", temple: "Temple", step_pyramid: "Step Pyramid",

};



const TILE_TOOLTIPS = {

  pharaoh: "Pharaoh — scored each epoch (sets of 3+)",

  god: "God — spend to take tiles from the auction track",

  gold: "Gold — worth 3 points at epoch end",

  nile: "Nile — 1 pt each; needs a flood tile to score",

  flood: "Flood — enables nile scoring (pairs with nile tiles)",

  ra: "Ra — discarded when drawn; triggers auction and advances Sun Boat",

  funeral: "Funeral disaster — discard 2 civilization tiles",

  drought: "Drought disaster — discard 2 nile tiles",

  war: "War disaster — discard 2 pharaoh tiles",

  earthquake: "Earthquake disaster — discard 2 monument tiles",

  art: "Art civilization — scored in sets at epoch end",

  religion: "Religion civilization — scored in sets at epoch end",

  writing: "Writing civilization — scored in sets at epoch end",

  agriculture: "Agriculture civilization — scored in sets at epoch end",

  astronomy: "Astronomy civilization — scored in sets at epoch end",

  sphinx: "Sphinx monument — unique types scored at epoch end",

  pyramid: "Pyramid monument — unique types scored at epoch end",

  obelisk: "Obelisk monument — unique types scored at epoch end",

  statue: "Statue monument — unique types scored at epoch end",

  mortuary: "Mortuary monument — unique types scored at epoch end",

  shrine: "Shrine monument — unique types scored at epoch end",

  temple: "Temple monument — unique types scored at epoch end",

  step_pyramid: "Step Pyramid monument — unique types scored at epoch end",

};



let ws;

let playerId = -1;

let roomCode = "";

let isHost = false;

let inLobby = false;

let gameLog = "";

let auctionReplay = [];

let pendingMessages = [];



const $ = (id) => document.getElementById(id);



function setStatus(text) {

  $("lobbyStatus").textContent = text;

}



function resetLobbyUI() {

  inLobby = false;

  roomCode = "";

  playerId = -1;

  isHost = false;

  $("lobbySetup").classList.remove("hidden");

  $("lobbyWaiting").classList.add("hidden");

  $("startBtn").classList.add("hidden");

  $("lobbyHint").classList.remove("hidden");

}



function renderLobby(msg) {

  inLobby = true;

  roomCode = msg.roomCode ?? roomCode;

  const count = msg.playerCount ?? (Number($("playerCount").value) || 2);

  const selfId = msg.playerId ?? playerId;

  const hostId = msg.hostId ?? (msg.host ? selfId : undefined);

  let roster = Array.isArray(msg.lobbyPlayers)
    ? [...msg.lobbyPlayers]
    : Array.isArray(msg.players)
      ? [...msg.players]
      : [];

  if (selfId >= 0 && !roster.some((p) => p.id === selfId)) {

    roster.push({
      id: selfId,
      name: $("playerName").value.trim() || `Player ${selfId + 1}`,
    });

  }

  roster.sort((a, b) => a.id - b.id);



  $("lobbySetup").classList.add("hidden");

  $("lobbyWaiting").classList.remove("hidden");

  $("lobbyHint").classList.add("hidden");

  $("lobbyRoomCode").textContent = roomCode;

  $("lobbyCapacity").textContent = `${roster.length} / ${count} players`;



  const ul = $("lobbyPlayers");

  ul.innerHTML = "";

  for (let i = 0; i < count; i++) {

    const li = document.createElement("li");

    const p = roster.find((pl) => pl.id === i);

    if (p) {

      const tags = [];

      if (p.id === hostId) tags.push("host");

      if (p.id === selfId) tags.push("you");

      li.textContent = tags.length ? `${p.name} (${tags.join(", ")})` : p.name;

      if (p.id === selfId) li.classList.add("you");

    } else {

      li.className = "empty-slot";

      li.textContent = "Waiting for player…";

    }

    ul.appendChild(li);

  }

}



function setTip(el, text) {

  if (text) el.setAttribute("data-tip", text);

  else el.removeAttribute("data-tip");

}



const tooltipEl = document.createElement("div");

tooltipEl.id = "tooltip";

tooltipEl.className = "tooltip";

tooltipEl.setAttribute("role", "tooltip");

document.body.appendChild(tooltipEl);



let tooltipTarget = null;



function positionTooltip(el) {

  const margin = 8;

  const gap = 6;

  const rect = el.getBoundingClientRect();



  tooltipEl.style.left = "0";

  tooltipEl.style.top = "0";

  const tipRect = tooltipEl.getBoundingClientRect();



  let top = rect.top - tipRect.height - gap;

  if (top < margin) top = rect.bottom + gap;

  top = Math.max(margin, Math.min(top, window.innerHeight - tipRect.height - margin));



  let left = rect.left + rect.width / 2 - tipRect.width / 2;

  left = Math.max(margin, Math.min(left, window.innerWidth - tipRect.width - margin));



  tooltipEl.style.left = `${left}px`;

  tooltipEl.style.top = `${top}px`;

}



function showTooltip(el) {

  const text = el.getAttribute("data-tip");

  if (!text) return;

  tooltipTarget = el;

  tooltipEl.textContent = text;

  tooltipEl.classList.add("visible");

  positionTooltip(el);

}



function hideTooltip() {

  tooltipTarget = null;

  tooltipEl.classList.remove("visible");

}



document.addEventListener("mouseover", (e) => {

  const el = e.target.closest("[data-tip]");

  if (el) showTooltip(el);

});



document.addEventListener("mouseout", (e) => {

  const el = e.target.closest("[data-tip]");

  if (el && !el.contains(e.relatedTarget)) hideTooltip();

});



document.addEventListener("focusin", (e) => {

  const el = e.target.closest("[data-tip]");

  if (el) showTooltip(el);

});



document.addEventListener("focusout", (e) => {

  const el = e.target.closest("[data-tip]");

  if (el && !el.contains(e.relatedTarget)) hideTooltip();

});



for (const evt of ["scroll", "resize"]) {

  window.addEventListener(evt, () => {

    if (tooltipTarget) positionTooltip(tooltipTarget);

  }, true);

}



function tileTooltip(tile) {

  if (tile.type === "ra") return TILE_TOOLTIPS.ra;

  if (tile.type === "disaster") return TILE_TOOLTIPS[tile.disaster];

  const t = tile.tile;

  if (t.kind === "civilization") return TILE_TOOLTIPS[t.civilization];

  if (t.kind === "monument") return TILE_TOOLTIPS[t.monument];

  return TILE_TOOLTIPS[t.kind];

}



function tileLabel(tile) {

  if (tile.type === "ra") return "RA";

  if (tile.type === "disaster") return tile.disaster.slice(0, 3).toUpperCase();

  const t = tile.tile;

  if (t.kind === "civilization") return t.civilization.slice(0, 3).toUpperCase();

  if (t.kind === "monument") return t.monument.slice(0, 3).toUpperCase();

  return t.kind.slice(0, 3).toUpperCase();

}



function tileColor(tile) {

  if (tile.type === "ra") return TILE_COLORS.ra;

  if (tile.type === "disaster") return TILE_COLORS[tile.disaster] ?? "#c0392b";

  const t = tile.tile;

  if (t.kind === "civilization") return TILE_COLORS[t.civilization] ?? "#5a9e5a";

  if (t.kind === "monument") return TILE_COLORS[t.monument] ?? "#8b6914";

  return TILE_COLORS[t.kind] ?? "#888";

}



function connect() {

  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {

    return Promise.resolve();

  }



  return new Promise((resolve, reject) => {

    const proto = location.protocol === "https:" ? "wss" : "ws";

    if (location.protocol === "file:") {

      setStatus("Open http://localhost:3000 in the browser (file:// cannot use WebSocket).");

      reject(new Error("file protocol"));

      return;

    }



    ws = new WebSocket(`${proto}://${location.host}`);

    ws.onopen = () => {

      setStatus("Connected to server");

      for (const msg of pendingMessages) ws.send(JSON.stringify(msg));

      pendingMessages = [];

      resolve();

    };

    ws.onmessage = (ev) => handleMessage(JSON.parse(ev.data));

    ws.onerror = () => {

      setStatus("Connection failed — is the server running? (bun run server)");

      reject(new Error("websocket error"));

    };

    ws.onclose = () => {

      setStatus("Disconnected. Create or join a room again.");

      resetLobbyUI();

      ws = null;

    };

  });

}



function send(msg) {

  if (ws?.readyState === WebSocket.OPEN) {

    ws.send(JSON.stringify(msg));

    return true;

  }

  pendingMessages.push(msg);

  return false;

}



function handleMessage(msg) {

  if (msg.type === "error") {

    setStatus(msg.message);

    return;

  }

  if (msg.type === "room") {

    playerId = msg.playerId;

    roomCode = msg.roomCode;

    isHost = msg.host;

    renderLobby(msg);

    setStatus(`Room ${roomCode} · You are player ${playerId + 1}${isHost ? " (host)" : ""}`);

    $("startBtn").classList.toggle("hidden", !isHost);

    return;

  }

  if (msg.type === "lobby") {

    renderLobby(msg);

    if (msg.message) setStatus(msg.message);

    return;

  }

  if (msg.type === "game_over") {

    gameLog = msg.log ?? gameLog;

    renderState(msg);

    return;

  }

  if (msg.type === "state" && msg.board) {

    renderState(msg);

  } else if (msg.type === "state" && msg.message) {

    setStatus(msg.message);

  }

}



function updateReplayFromLog(jsonl) {

  if (!jsonl) return;

  const lines = jsonl.trim().split("\n");

  auctionReplay = [];

  for (const line of lines) {

    try {

      const e = JSON.parse(line);

      if (e.type === "auction_resolved") {

        const bids = e.bids.map((b) => b.sun).join(",");

        const pass = e.passes.length ? ` pass×${e.passes.length}` : "";

        auctionReplay.push(

          `[E${e.epoch} #${e.auctionIndex}] ${e.trigger} lot=${e.lotTiles.length} → ${e.outcome}${e.winningSun ? ` @${e.winningSun}` : ""} bids:${bids}${pass}`,

        );

      }

    } catch (_) {}

  }

  $("replayLog").textContent = auctionReplay.join("\n") || "(no auctions yet)";

}



function renderState(msg) {

  $("lobby").classList.add("hidden");

  $("game").classList.remove("hidden");

  const b = msg.board;

  $("roomInfo").textContent = `Room ${roomCode} · Player ${playerId + 1}`;

  $("epochInfo").textContent = `Epoch ${b.epoch} · Deck ${b.deckRemaining}`;

  setTip($("epochInfo"), `Epoch ${b.epoch} of 3 · ${b.deckRemaining} tiles left in the bag`);

  $("centerSun").textContent = b.centerSun;

  $("sunBoat").textContent = `position ${b.sunBoatPosition}`;

  setTip($("sunBoat"), `Sun Boat at position ${b.sunBoatPosition} — epoch ends at track end`);



  const trackMax = { 2: 6, 3: 8, 4: 9, 5: 10 }[b.playerCount] ?? 8;

  $("sunBoatTrack").innerHTML = "";

  for (let i = 0; i <= trackMax; i++) {

    const slot = document.createElement("div");

    slot.className = "track-slot";

    if (i === b.sunBoatPosition) {

      const boat = document.createElement("div");

      boat.className = "boat-marker";

      setTip(boat, "Sun Boat — advances when Ra tiles are drawn");

      slot.appendChild(boat);

    }

    if (i === trackMax) setTip(slot, "Track end — reaching here ends the epoch");

    $("sunBoatTrack").appendChild(slot);

  }



  $("auctionTrack").innerHTML = "";

  for (const tile of b.auctionTrack) {

    const el = document.createElement("span");

    el.className = "tile";

    el.textContent = tileLabel(tile);

    el.style.background = tileColor(tile);

    setTip(el, tileTooltip(tile));

    $("auctionTrack").appendChild(el);

  }



  $("players").innerHTML = "";

  for (const p of b.players) {

    const card = document.createElement("div");

    card.className = "player-card" + (p.id === b.currentPlayerId ? " active" : "");

    const header = document.createElement("h4");

    const botTag = p.name?.startsWith("Bot") ? " 🤖" : "";

    header.textContent = `Player ${p.id + 1}${botTag} · ${p.score} pts`;

    setTip(header, p.name?.startsWith("Bot") ? "Bot player" : `Player ${p.id + 1}`);

    card.appendChild(header);



    const sunRow = document.createElement("div");

    for (const s of p.faceUpSuns) {

      const sun = document.createElement("span");

      sun.className = "sun";

      sun.textContent = s;

      setTip(sun, `Face-up sun disk — bid value ${s}`);

      sunRow.appendChild(sun);

    }

    for (const s of p.faceDownSuns ?? []) {

      const down = document.createElement("span");

      down.className = "sun down";

      down.textContent = s;

      setTip(down, `Face-down sun disk ${s} — used this epoch, scores at game end`);

      sunRow.appendChild(down);

    }

    card.appendChild(sunRow);



    const tileRow = document.createElement("div");

    for (const t of p.tiles) {

      const fake = { type: "storeable", tile: t };

      const tileEl = document.createElement("span");

      tileEl.className = "tile";

      tileEl.style.background = tileColor(fake);

      tileEl.textContent = tileLabel(fake);

      setTip(tileEl, tileTooltip(fake));

      tileRow.appendChild(tileEl);

    }

    card.appendChild(tileRow);



    if (p.id === b.currentPlayerId) setTip(card, "Active player — it's their turn");

    $("players").appendChild(card);

  }



  const mode = b.gameMode.mode;

  let turnText = `Turn: Player ${b.currentPlayerId + 1}`;

  if (mode === "in_auction") turnText = `Auction · Player ${b.gameMode.order[0] + 1} to bid`;

  if (mode === "resolve_disasters") turnText = "Resolve disaster";

  if (mode === "epoch_scoring") turnText = "Epoch scoring";

  if (mode === "game_over") {

    const w = msg.winnerId ?? b.gameMode.winnerId;

    const scores = b.players.map((p) => p.score).join("–");

    turnText = `Game over! Winner: Player ${w + 1} (${scores} pts)`;

  }

  $("turnInfo").textContent = turnText;

  setTip($("turnInfo"), turnTooltip(mode, b, msg));



  $("actionButtons").innerHTML = "";

  const legal = mode === "game_over" ? [] : (msg.legal ?? []);

  for (const action of legal) {

    const btn = document.createElement("button");

    btn.textContent = actionLabel(action);

    setTip(btn, actionTooltip(action));

    btn.onclick = () => send({ type: "action", roomCode, action });

    $("actionButtons").appendChild(btn);

  }

  if (mode === "game_over") {

    $("actionHint").textContent = "Game complete — Export log to save the replay";

  } else {

    $("actionHint").textContent = legal.length ? "" : "Waiting…";

  }



  if (msg.log) {

    gameLog = msg.log;

    updateReplayFromLog(msg.log);

  } else {

    updateReplay(b);

  }

}



function storeableName(tile) {

  if (tile.kind === "civilization") return TILE_NAMES[tile.civilization];

  if (tile.kind === "monument") return TILE_NAMES[tile.monument];

  return TILE_NAMES[tile.kind] ?? tile.kind;

}



function turnTooltip(mode, b, msg = {}) {

  switch (mode) {

    case "in_auction":

      return `Auction in progress — player ${b.gameMode.order[0] + 1} bids first in order`;

    case "resolve_disasters":

      return "Choose tiles to discard for disaster resolution";

    case "epoch_scoring":

      return "Epoch ended — tiles scored, suns reset for next epoch";

    case "game_over": {

      const w = msg.winnerId ?? b.gameMode.winnerId;

      return `Final scores — Player ${w + 1} wins`;

    }

    default:

      return `Player ${b.currentPlayerId + 1}'s turn — draw, invoke Ra, or spend God tiles`;

  }

}



function actionTooltip(a) {

  switch (a.type) {

    case "draw_tile": return "Draw a tile from the bag onto the auction track (or trigger Ra)";

    case "invoke_ra": return "Start an auction for all tiles on the track";

    case "enter_god_mode": return "Spend God tile(s) to take tiles from the auction track";

    case "god_take": return `Take tile #${a.tileIndex + 1} from the auction track`;

    case "finish_gods": return "Finish spending God tiles";

    case "bid": return `Bid sun disk ${a.sun} — must be higher than previous bids`;

    case "pass": return "Pass — skip bidding this auction";

    case "discard_for_disaster": return `Discard a ${storeableName(a.tile)} tile to satisfy disaster`;

    case "begin_new_epoch": return "Start the next epoch";

    default: return "";

  }

}



function actionLabel(a) {

  switch (a.type) {

    case "draw_tile": return "Draw tile";

    case "invoke_ra": return "Invoke Ra";

    case "enter_god_mode": return "Use God";

    case "god_take": return `Take tile #${a.tileIndex + 1}`;

    case "finish_gods": return "Done (Gods)";

    case "bid": return `Bid ${a.sun}`;

    case "pass": return "Pass";

    case "discard_for_disaster": return `Discard ${storeableName(a.tile)}`;

    case "begin_new_epoch": return "Next epoch";

    default: return a.type;

  }

}



function updateReplay() {

  if (!auctionReplay.length) {

    $("replayLog").textContent = "(no auctions yet)";

  }

}



$("createBtn").onclick = async () => {

  if (inLobby) return;

  try {

    await connect();

    send({

      type: "create",

      playerName: $("playerName").value,

      playerCount: Number($("playerCount").value),

    });

  } catch (_) {}

};



$("joinBtn").onclick = async () => {

  if (inLobby) return;

  try {

    await connect();

    send({

      type: "join",

      roomCode: $("roomCode").value.toUpperCase(),

      playerName: $("playerName").value,

    });

  } catch (_) {}

};



$("startBtn").onclick = async () => {

  if (!roomCode) {

    setStatus("Create a room first.");

    return;

  }

  try {

    await connect();

    if (!send({ type: "start", roomCode })) {

      setStatus("Connecting… click Start again.");

    }

  } catch (_) {}

};



$("exportBtn").onclick = () => {

  if (!gameLog) {

    $("actionHint").textContent = "Log available after game ends (saved server-side too)";

    return;

  }

  const blob = new Blob([gameLog], { type: "application/jsonl" });

  const a = document.createElement("a");

  a.href = URL.createObjectURL(blob);

  a.download = `bargains_${roomCode}.jsonl`;

  a.click();

};



function escapeHtml(text) {

  return text

    .replace(/&/g, "&amp;")

    .replace(/</g, "&lt;")

    .replace(/>/g, "&gt;")

    .replace(/"/g, "&quot;");

}



function inlineMd(text) {

  return escapeHtml(text)

    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")

    .replace(/`([^`]+)`/g, "<code>$1</code>")

    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

}



function renderMarkdown(md) {

  const lines = md.replace(/\r\n/g, "\n").split("\n");

  const out = [];

  let i = 0;



  while (i < lines.length) {

    const line = lines[i];



    if (/^---+$/.test(line.trim())) {

      out.push("<hr>");

      i++;

      continue;

    }



    if (line.startsWith("### ")) {

      out.push(`<h3>${inlineMd(line.slice(4))}</h3>`);

      i++;

      continue;

    }

    if (line.startsWith("## ")) {

      out.push(`<h2>${inlineMd(line.slice(3))}</h2>`);

      i++;

      continue;

    }

    if (line.startsWith("# ")) {

      out.push(`<h1>${inlineMd(line.slice(2))}</h1>`);

      i++;

      continue;

    }



    if (line.includes("|") && i + 1 < lines.length && /^\|?[\s\-:|]+\|?$/.test(lines[i + 1])) {

      const rows = [];

      while (i < lines.length && lines[i].includes("|")) {

        const cells = lines[i].split("|").slice(1, -1).map((c) => c.trim());

        if (cells.length) rows.push(cells);

        i++;

      }

      if (rows.length >= 2) {

        const header = rows[0].map((c) => `<th>${inlineMd(c)}</th>`).join("");

        const body = rows.slice(2).map((row) =>

          `<tr>${row.map((c) => `<td>${inlineMd(c)}</td>`).join("")}</tr>`,

        ).join("");

        out.push(`<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>`);

      }

      continue;

    }



    if (/^\d+\.\s/.test(line)) {

      const items = [];

      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {

        items.push(`<li>${inlineMd(lines[i].replace(/^\d+\.\s/, ""))}</li>`);

        i++;

      }

      out.push(`<ol>${items.join("")}</ol>`);

      continue;

    }



    if (/^[-*]\s/.test(line)) {

      const items = [];

      while (i < lines.length && /^[-*]\s/.test(lines[i])) {

        items.push(`<li>${inlineMd(lines[i].replace(/^[-*]\s/, ""))}</li>`);

        i++;

      }

      out.push(`<ul>${items.join("")}</ul>`);

      continue;

    }



    if (line.trim() === "") {

      i++;

      continue;

    }



    const para = [line];

    i++;

    while (i < lines.length && lines[i].trim() !== "" && !/^#{1,3}\s/.test(lines[i]) && !/^[-*]\s/.test(lines[i]) && !/^\d+\.\s/.test(lines[i]) && !lines[i].includes("|")) {

      para.push(lines[i]);

      i++;

    }

    out.push(`<p>${inlineMd(para.join(" "))}</p>`);

  }



  return out.join("\n");

}



let rulesLoaded = false;



async function openRules() {

  const modal = $("rulesModal");

  modal.classList.remove("hidden");

  modal.setAttribute("aria-hidden", "false");



  if (!rulesLoaded) {

    $("rulesBody").textContent = "Loading rules…";

    try {

      const res = await fetch("/RULES.md");

      if (!res.ok) throw new Error("Failed to load");

      const md = await res.text();

      $("rulesBody").innerHTML = renderMarkdown(md);

      rulesLoaded = true;

    } catch {

      $("rulesBody").textContent = "Could not load rules. Is the server running?";

    }

  }

}



function closeRules() {

  const modal = $("rulesModal");

  modal.classList.add("hidden");

  modal.setAttribute("aria-hidden", "true");

}



$("rulesBtn").onclick = () => openRules();

$("rulesClose").onclick = () => closeRules();

$("rulesBackdrop").onclick = () => closeRules();

document.addEventListener("keydown", (e) => {

  if (e.key === "Escape" && !$("rulesModal").classList.contains("hidden")) closeRules();

});



// Auto-connect when page loads from server

if (location.protocol !== "file:") {

  connect().catch(() => {});

}


