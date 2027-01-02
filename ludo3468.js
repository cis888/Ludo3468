// ludo3468.js
"use strict";

/* ==========================================================================
   BLOCK 1 / 8: KONFIGURATION, TEXTE, SOUND-MANAGER & BRETT-GEOMETRIE
   ========================================================================== */

const APP_VERSION = "v1.10";
const ShowPolygon = 0; // 1: anzeigen, 0: ausblenden (Default)
const TURN_TIMEOUT_SEC = 30;          // Normale Zugzeit (aktiv) & t(inaktivität bis wurf) in Sekunden
const INACTIVE_STEP_TIMEOUT_SEC = 1;  // t(wurf bis zug) & t(wurf bis wurf) bei Inaktivität in Sekunden
const USE_SOUND_FILES = true; // true setzen, sobald MP3s im Ordner sounds/ liegen

const PLAYER_PALETTE = new Array(
  { id: 0, name: "ROT",     color: "red",            textColor: "red",            stroke: "black" },
  { id: 1, name: "GRÜN",    color: "MediumSeaGreen", textColor: "MediumSeaGreen", stroke: "black" },
  { id: 2, name: "ORANGE",  color: "orange",         textColor: "orange",         stroke: "black" },
  { id: 3, name: "LILA",    color: "Magenta",        textColor: "Magenta",        stroke: "black" },
  { id: 4, name: "BLAU",    color: "dodgerblue",     textColor: "dodgerblue",     stroke: "black" },
  { id: 5, name: "SILBER",  color: "silver",         textColor: "silver",         stroke: "black" },
  { id: 6, name: "SCHWARZ", color: "black",          textColor: "silver",         stroke: "white" },
  { id: 7, name: "GELB",    color: "yellow",         textColor: "yellow",         stroke: "black" }
);

const GAME_TEXTS = {
  mustLeaveHouse: (p) => `${p} muss aus dem Haus fahren!`,
  turnStart:      (p) => `${p} ist am Zug.`,
  rollAttempt:    (p, val, attempt) => `${p} würfelt ${val} (Versuch ${attempt}/3).`,
  rollNoMove:     (p, val) => `${p} würfelt ${val} – kein Zug möglich.`,
  mustClearStart: (p) => `${p} muss vom Start ziehen!`,
  kicked:         (p, victim) => `${p} hat ${victim} gekickt.`,
  deployed:       (p) => `${p} fährt aus dem Haus.`,
  enteredGoal:    (p) => `${p} ist in die Potte eingefahren.`,
  movedSteps:     (p, steps) => `${p} zieht ${steps} Felder vor.`,
  winner:         (p) => `\u{1F3C6} ${p} gewinnt!`,
  timeoutRoll:    (p) => `Zeit abgelaufen: Automatischer Wurf für ${p} ausgeführt!`,
  timeoutMove:    (p) => `Zeit abgelaufen: Automatischer Zug für ${p} ausgeführt!`,
  playerLeftBot:  (colorName, oldName) => `${colorName} (${oldName}) ist ausgestiegen – Bot übernimmt!`
};

const SoundManager = {
  muted: localStorage.getItem("ludo_muted") === "true",
  files: {
    "dice-roll": "sounds/dice-roll.mp3",
    "dice-six": "sounds/dice-six.mp3",
    "piece-step": "sounds/piece-step.mp3",
    "piece-deploy": "sounds/piece-deploy.mp3",
    "piece-kick": "sounds/piece-kick.mp3",
    "piece-goal": "sounds/piece-goal.mp3",
    "player-win": "sounds/player-win.mp3"
  },
  activeAudios: new Set(),

  init() {
    this.updateUI();
  },

  toggle() {
    this.setMuted(!this.muted);
  },

  setMuted(flag) {
    this.muted = Boolean(flag);
    localStorage.setItem("ludo_muted", String(this.muted));
    if (this.muted) {
      this.activeAudios.forEach((a) => {
        try {
          a.pause();
          a.currentTime = 0;
        } catch (_) {}
      });
      this.activeAudios.clear();
    }
    this.updateUI();
    const diceFrame = document.getElementById("diceFrame");
    if (diceFrame && diceFrame.contentWindow) {
      diceFrame.contentWindow.postMessage({ type: "SET_MUTED", muted: this.muted }, "*");
    }
  },

  updateUI() {
    const btn = document.getElementById("soundToggleBtn");
    if (btn) {
      btn.textContent = this.muted ? "\u{1F507}" : "\u{1F50A}";
    }
  },

  play(eventName, fromRemote = false) {
    if (!fromRemote && typeof Network !== "undefined" && Network.role === "host") {
      Network.broadcastSound(eventName);
    }
    if (this.muted || !USE_SOUND_FILES) return;
    const src = Object.prototype.hasOwnProperty.call(this.files, eventName) ? this.files[eventName] : null;
    if (!src) return;
    try {
      const audio = new Audio(src);
      this.activeAudios.add(audio);
      audio.addEventListener("ended", () => this.activeAudios.delete(audio));
      audio.addEventListener("error", () => this.activeAudios.delete(audio));
      audio.play().catch(() => {});
    } catch (_) {}
  }
};

function buildBoardGeometry(playerCount) {
  const N = new Array(3, 4, 6, 8).includes(playerCount) ? playerCount : 4;
  const armLen = N <= 4 ? 6 : 4;
  const sectorRingLen = armLen * 2 + 2;
  const totalRing = N * sectorRingLen;

  const alpha = (2 * Math.PI) / N;
  const halfAlpha = alpha / 2;

  const cornerUnits = 1.0 / Math.tan(halfAlpha);
  const outerUnits = cornerUnits + armLen;

  const polySides = 3 * N;
  const beta = (2 * Math.PI) / polySides;
  const halfBeta = beta / 2;
  const polyCornerR = outerUnits / Math.cos(halfBeta);

  const baseAngle = N === 3 ? 0 : -Math.PI / 2;

  const rawRot = (ux, uy, angle) => ({
    x: ux * Math.cos(angle) - uy * Math.sin(angle),
    y: ux * Math.sin(angle) + uy * Math.cos(angle)
  });

  const allFieldUnitPts = new Array();
  for (let s = 0; s < N; s++) {
    const angle = baseAngle + s * alpha;
    allFieldUnitPts.push(rawRot(outerUnits, -1.0, angle));
    allFieldUnitPts.push(rawRot(outerUnits,  0.0, angle));
    allFieldUnitPts.push(rawRot(outerUnits,  1.0, angle));
    allFieldUnitPts.push(rawRot(outerUnits,       2.1, angle));
    allFieldUnitPts.push(rawRot(outerUnits,       3.1, angle));
    allFieldUnitPts.push(rawRot(outerUnits - 1.0, 2.1, angle));
    allFieldUnitPts.push(rawRot(outerUnits - 1.0, 3.1, angle));
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  allFieldUnitPts.forEach((p) => {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  });

  const radiusFactor = N === 3 ? 0.41 : (N === 4 ? 0.40 : (N === 6 ? 0.36 : 0.33));
  const maxSpan = Math.max(maxX - minX, maxY - minY);

  const d = (1000 - 28) / (maxSpan + 2 * radiusFactor);
  const fieldRadius = d * radiusFactor;

  const centerX = 500 - ((minX + maxX) / 2) * d;
  const centerY = 500 - ((minY + maxY) / 2) * d;

  const rot = (ux, uy, angle) => ({
    x: centerX + (ux * Math.cos(angle) - uy * Math.sin(angle)) * d,
    y: centerY + (ux * Math.sin(angle) + uy * Math.cos(angle)) * d
  });

  const polyUnitVertices = new Array();
  for (let k = 0; k < polySides; k++) {
    const vAngle = baseAngle - halfBeta + k * beta;
    polyUnitVertices.push({
      x: centerX + polyCornerR * Math.cos(vAngle) * d,
      y: centerY + polyCornerR * Math.sin(vAngle) * d
    });
  }

  const ring = new Array();
  const sectors = new Array();

  for (let s = 0; s < N; s++) {
    const angle = baseAngle + s * alpha;

    for (let i = 1; i <= armLen; i++) {
      const pt = rot(cornerUnits + i, -1.0, angle);
      ring.push({ index: ring.length, x: pt.x, y: pt.y, isStartOf: null });
    }

    const tipMid = rot(outerUnits, 0, angle);
    ring.push({ index: ring.length, x: tipMid.x, y: tipMid.y, isStartOf: null });

    const startPt = rot(outerUnits, 1.0, angle);
    const entryIndex = ring.length;
    ring.push({ index: entryIndex, x: startPt.x, y: startPt.y, isStartOf: s });

    for (let i = 1; i <= armLen; i++) {
      const pt = rot(outerUnits - i, 1.0, angle);
      ring.push({ index: ring.length, x: pt.x, y: pt.y, isStartOf: null });
    }

    const goals = new Array();
    for (let g = 0; g < 4; g++) {
      const pt = rot(outerUnits - (g + 1), 0, angle);
      goals.push({ step: g, x: pt.x, y: pt.y });
    }

    const depotOffsets = new Array(
      new Array(outerUnits,       2.1),
      new Array(outerUnits,       3.1),
      new Array(outerUnits - 1.0, 2.1),
      new Array(outerUnits - 1.0, 3.1)
    );
    const depot = depotOffsets.map((pair, idx) => {
      const pt = rot(pair.at(0), pair.at(1), angle);
      return { slot: idx, x: pt.x, y: pt.y };
    });

    const arrowFrom = rot(outerUnits - 0.15, 1.55, angle);
    const arrowTo = rot(outerUnits - 1.05, 1.55, angle);

    sectors.push({
      sectorIndex: s,
      angle,
      entryIndex,
      goals,
      depot,
      arrow: { x1: arrowFrom.x, y1: arrowFrom.y, x2: arrowTo.x, y2: arrowTo.y }
    });
  }

  let minCenterDist = Infinity;
  ring.forEach((c) => {
    const dist = Math.hypot(c.x - centerX, c.y - centerY);
    if (dist < minCenterDist) minCenterDist = dist;
  });
  sectors.forEach((sec) => {
    sec.goals.forEach((g) => {
      const dist = Math.hypot(g.x - centerX, g.y - centerY);
      if (dist < minCenterDist) minCenterDist = dist;
    });
  });
  const diceCircleRadius = Math.max(36, minCenterDist - fieldRadius - 2);

  return {
    playerCount: N,
    armLen,
    sectorRingLen,
    totalRing,
    fieldRadius,
    diceCircleRadius,
    diceCenter: { x: centerX, y: centerY },
    polygonVertices: polyUnitVertices,
    ring,
    sectors
  };
}

/* ==========================================================================
   BLOCK 2 / 8: SPIELZUSTAND, 30S-TIMER & ZUGREGEL-BERECHNUNG
   ========================================================================== */

const STEP_DELAY_MS = 165;

const GameState = {
  boardCount: 4,
  geometry: null,
  players: new Array(),
  currentTurn: 0,
  diceValue: null,
  rollAttempts: 0,
  canRoll: true,
  isAnimating: false,
  validMoves: new Array(),
  logs: new Array(),
  winnerSlot: null
};

const TurnTimer = {
  intervalId: null,
  fallbackTimerId: null,
  remainingSec: TURN_TIMEOUT_SEC,
  isInactiveTurn: false,

  stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.fallbackTimerId !== null) {
      clearTimeout(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
  },

  resetActivity() {
    this.isInactiveTurn = false;
  },

  updateUI() {
    const badge = document.getElementById("turnTimerBadge");
    if (!badge) return;
    badge.textContent = this.remainingSec + "s";
    badge.classList.toggle("urgent", this.remainingSec <= 5 && this.intervalId !== null);
  },

  start(player) {
    this.stop();
    this.remainingSec = this.isInactiveTurn ? INACTIVE_STEP_TIMEOUT_SEC : TURN_TIMEOUT_SEC;
    this.updateUI();

    if (!player || player.type === "bot" || player.type === "empty" || GameState.winnerSlot !== null) {
      return;
    }

    this.intervalId = setInterval(() => {
      if (GameState.isAnimating || GameState.winnerSlot !== null) return;
      this.remainingSec -= 1;
      this.updateUI();

      if (this.remainingSec <= 0) {
        this.stop();
        this.onTimeout(player);
      }
    }, 1000);
  },

  onTimeout(player) {
    if (!Network.isHostOrLocal()) return;
    if (GameState.currentTurn !== player.slot) return;

    this.isInactiveTurn = true;

    if (GameState.canRoll) {
      const expectedAttempt = GameState.rollAttempts;
      addLog(player.color, GAME_TEXTS.timeoutRoll(formatPlayerLabel(player)));
      const diceFrame = document.getElementById("diceFrame");
      if (diceFrame && diceFrame.contentWindow) {
        diceFrame.contentWindow.postMessage({ type: "TRIGGER_ROLL" }, "*");
      }
      this.fallbackTimerId = setTimeout(() => {
        this.fallbackTimerId = null;
        if (GameState.currentTurn === player.slot && GameState.canRoll && !GameState.isAnimating && GameState.rollAttempts === expectedAttempt) {
          handleDiceRolled(Math.floor(Math.random() * 6) + 1);
        }
      }, 2200);
    } else if (GameState.validMoves.length > 0) {
      addLog(player.color, GAME_TEXTS.timeoutMove(formatPlayerLabel(player)));
      BotController.chooseMove(player, GameState.validMoves, 50);
    }
  }
};

function createDefaultSlots(count) {
  const selectedColors = PLAYER_PALETTE.slice(0, count);
  let botCounter = 0;
  return selectedColors.map((colorObj, slot) => {
    const isBot = slot >= 2;
    if (isBot) botCounter += 1;
    return {
      slot,
      color: colorObj,
      name: isBot ? "Bot " + botCounter : "Spieler " + (slot + 1),
      type: isBot ? "bot" : "human-local",
      peerId: null,
      pawns: new Array(-1, -1, -1, -1)
    };
  });
}

function addLog(colorObj, message) {
  const entry = {
    color: colorObj || { color: "gray", textColor: "gray", name: "INFO" },
    text: message,
    time: new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
  };
  GameState.logs.unshift(entry);
  renderLogs();
}

function formatPlayerLabel(player) {
  return player.color.name + " (" + player.name + ")";
}

function relToGlobalRing(playerSlot, relSteps) {
  const geo = GameState.geometry;
  const entry = geo.sectors.at(playerSlot).entryIndex;
  return (entry + relSteps) % geo.totalRing;
}

function areAllPawnsInHouse(player) {
  return player.pawns.every((pos) => pos === -1);
}

function needsThreeRollAttempts(player) {
  const totalRing = GameState.geometry.totalRing;
  const hasHousePawn = player.pawns.some((pos) => pos === -1);
  const hasTrackPawn = player.pawns.some((pos) => pos >= 0 && pos < totalRing);
  return hasHousePawn && !hasTrackPawn;
}

function countPawnsInGoal(player) {
  const totalRing = GameState.geometry.totalRing;
  return player.pawns.filter((pos) => pos >= totalRing).length;
}

function findOpponentAtGlobalRing(ownSlot, globalIdx) {
  const totalRing = GameState.geometry.totalRing;
  for (const p of GameState.players) {
    if (p.type === "empty" || p.slot === ownSlot) continue;
    for (let i = 0; i < 4; i++) {
      const pos = p.pawns.at(i);
      if (pos >= 0 && pos < totalRing) {
        if (relToGlobalRing(p.slot, pos) === globalIdx) {
          return { playerSlot: p.slot, pawnIdx: i };
        }
      }
    }
  }
  return null;
}

function computeValidMoves(player, dice) {
  const totalRing = GameState.geometry.totalRing;
  const maxGoalPos = totalRing + 3;
  const moves = new Array();

  const ownOccupied = new Set(player.pawns.filter((p) => p >= 0));
  const pawnOnStartIdx = player.pawns.findIndex((p) => p === 0);
  const hasHousePawn = player.pawns.some((p) => p === -1);

  if (dice === 6 && hasHousePawn && pawnOnStartIdx === -1) {
    const housePawnIdx = player.pawns.findIndex((p) => p === -1);
    const startGlobal = relToGlobalRing(player.slot, 0);
    const kicked = findOpponentAtGlobalRing(player.slot, startGlobal);
    moves.push({ pawnIdx: housePawnIdx, fromPos: -1, toPos: 0, action: "deploy", kicked, mustClearStart: false });
    return moves;
  }

  player.pawns.forEach((pos, idx) => {
    if (pos === -1) return;
    const target = pos + dice;
    if (target > maxGoalPos) return;
    if (ownOccupied.has(target)) return;

    let kicked = null;
    if (target < totalRing) {
      const targetGlobal = relToGlobalRing(player.slot, target);
      kicked = findOpponentAtGlobalRing(player.slot, targetGlobal);
    }

    const entersGoalNow = pos < totalRing && target >= totalRing;

    moves.push({
      pawnIdx: idx,
      fromPos: pos,
      toPos: target,
      action: entersGoalNow ? "goal" : "move",
      kicked,
      mustClearStart: false
    });
  });

  if (pawnOnStartIdx !== -1 && hasHousePawn) {
    const clearStartMoves = moves.filter((m) => m.pawnIdx === pawnOnStartIdx);
    if (clearStartMoves.length > 0) {
      clearStartMoves.forEach((m) => { m.mustClearStart = true; });
      return clearStartMoves;
    }
  }

  return moves;
}
/* ==========================================================================
   BLOCK 3 / 8: ZUGABLAUF, SCHRITT-ANIMATION & BOT-CONTROLLER
   ========================================================================== */

function startNewMatch(boardCount, configuredPlayers) {
  TurnTimer.stop();
  TurnTimer.resetActivity();
  BotController.clearTimers();
  GameState.boardCount = boardCount;
  GameState.geometry = buildBoardGeometry(boardCount);
  GameState.players = configuredPlayers.map((p) => ({
    ...p,
    pawns: new Array(-1, -1, -1, -1)
  }));
  GameState.logs = new Array();
  GameState.winnerSlot = null;
  GameState.isAnimating = false;

  const firstActive = GameState.players.find((p) => p.type !== "empty");
  GameState.currentTurn = firstActive ? firstActive.slot : 0;

  renderBoard();
  renderPlayersBar();
  prepareTurn(true);
}

function prepareTurn(resetAttempts = true) {
  const player = GameState.players.at(GameState.currentTurn);
  if (!player || player.type === "empty") {
    advanceToNextPlayer();
    return;
  }

  BotController.clearTimers();
  if (resetAttempts) {
    GameState.rollAttempts = 0;
    TurnTimer.resetActivity();
  }
  GameState.diceValue = null;
  GameState.validMoves = new Array();
  GameState.canRoll = true;
  GameState.isAnimating = false;

  if (needsThreeRollAttempts(player) && GameState.rollAttempts === 0) {
    addLog(player.color, GAME_TEXTS.mustLeaveHouse(formatPlayerLabel(player)));
  } else {
    addLog(player.color, GAME_TEXTS.turnStart(formatPlayerLabel(player)));
  }

  renderPlayersBar();
  renderPawns();
  syncDiceState();
  Network.broadcastState();

  if (player.type === "bot") {
    TurnTimer.stop();
    if (Network.isHostOrLocal()) {
      BotController.onTurnStart(player);
    }
  } else {
    TurnTimer.start(player);
  }
}

function triggerRemoteDiceVisual(value) {
  const diceFrame = document.getElementById("diceFrame");
  if (diceFrame && diceFrame.contentWindow) {
    diceFrame.contentWindow.postMessage({ type: "SHOW_REMOTE_ROLL", value }, "*");
  }
}

function handleDiceRolled(value, fromRemoteClient = false) {
  const player = GameState.players.at(GameState.currentTurn);
  if (!player || !GameState.canRoll || GameState.isAnimating || GameState.winnerSlot !== null) return;

  BotController.clearTimers();
  GameState.canRoll = false;
  GameState.diceValue = value;
  GameState.rollAttempts += 1;

  if (fromRemoteClient) {
    triggerRemoteDiceVisual(value);
  }
  if (Network.role === "host") {
    Network.broadcastDiceRoll(value, player.peerId || null);
  }

  if (value === 6) SoundManager.play("dice-six");

  const moves = computeValidMoves(player, value);
  GameState.validMoves = moves;

  if (moves.length === 0) {
    TurnTimer.stop();
    if (needsThreeRollAttempts(player) && GameState.rollAttempts < 3) {
      addLog(player.color, GAME_TEXTS.rollAttempt(formatPlayerLabel(player), value, GameState.rollAttempts));
      GameState.canRoll = true;
      syncDiceState();
      Network.broadcastState();
      if (player.type === "bot") {
        if (Network.isHostOrLocal()) BotController.onTurnStart(player);
      } else {
        TurnTimer.start(player);
      }
      return;
    }

    addLog(player.color, GAME_TEXTS.rollNoMove(formatPlayerLabel(player), value));
    Network.broadcastState();
    setTimeout(() => {
      if (value === 6) {
        prepareTurn(false);
      } else {
        advanceToNextPlayer();
      }
    }, 650);
    return;
  }

  const isStartClearRequired = moves.some((m) => m.mustClearStart);
  if (isStartClearRequired) {
    addLog(player.color, GAME_TEXTS.mustClearStart(formatPlayerLabel(player)));
  }

  renderPawns();
  syncDiceState();
  Network.broadcastState();

  if (player.type === "bot") {
    TurnTimer.stop();
    if (Network.isHostOrLocal()) {
      BotController.chooseMove(player, moves);
    }
  } else {
    TurnTimer.start(player);
    const isDeployMove = moves.length === 1 && moves.at(0).action === "deploy";
    if (isDeployMove) {
      setTimeout(() => executeMove(moves.at(0)), 420);
    }
  }
}

function executeMove(move) {
  const player = GameState.players.at(GameState.currentTurn);
  if (!player || GameState.isAnimating) return;

  if (!Network.isHostOrLocal()) {
    if (!isLocalControlled(player)) return;
    GameState.validMoves = new Array();
    renderPawns();
    Network.sendToHost({ type: "CLIENT_MOVE", move });
    return;
  }

  TurnTimer.stop();
  BotController.clearTimers();
  GameState.validMoves = new Array();
  GameState.isAnimating = true;
  renderPawns();
  syncDiceState();

  const steps = new Array();
  if (move.action === "deploy") {
    steps.push(0);
  } else {
    for (let pos = move.fromPos + 1; pos <= move.toPos; pos++) {
      steps.push(pos);
    }
  }

  let stepIdx = 0;

  const advanceStep = () => {
    const currentPos = steps.at(stepIdx);
    player.pawns.splice(move.pawnIdx, 1, currentPos);
    renderPawns();
    Network.broadcastState();

    const isLastStep = stepIdx === steps.length - 1;

    if (!isLastStep) {
      SoundManager.play("piece-step");
      stepIdx += 1;
      setTimeout(advanceStep, STEP_DELAY_MS);
      return;
    }

    GameState.isAnimating = false;

    if (move.kicked) {
      const victim = GameState.players.at(move.kicked.playerSlot);
      victim.pawns.splice(move.kicked.pawnIdx, 1, -1);
      SoundManager.play("piece-kick");
      addLog(player.color, GAME_TEXTS.kicked(formatPlayerLabel(player), formatPlayerLabel(victim)));
    } else if (move.action === "deploy") {
      SoundManager.play("piece-deploy");
      addLog(player.color, GAME_TEXTS.deployed(formatPlayerLabel(player)));
    } else if (move.action === "goal") {
      SoundManager.play("piece-goal");
      addLog(player.color, GAME_TEXTS.enteredGoal(formatPlayerLabel(player)));
    } else {
      SoundManager.play("piece-step");
      addLog(player.color, GAME_TEXTS.movedSteps(formatPlayerLabel(player), GameState.diceValue));
    }

    renderPlayersBar();
    renderPawns();

    if (countPawnsInGoal(player) === 4) {
      GameState.winnerSlot = player.slot;
      SoundManager.play("player-win");
      addLog(player.color, GAME_TEXTS.winner(formatPlayerLabel(player)));
      syncDiceState();
      Network.broadcastState();
      return;
    }

    if (GameState.diceValue === 6) {
      prepareTurn(false);
    } else {
      advanceToNextPlayer();
    }

    Network.broadcastState();
  };

  advanceStep();
}

function advanceToNextPlayer() {
  const N = GameState.players.length;
  for (let step = 1; step <= N; step++) {
    const nextIdx = (GameState.currentTurn + step) % N;
    if (GameState.players.at(nextIdx).type !== "empty") {
      GameState.currentTurn = nextIdx;
      prepareTurn(true);
      return;
    }
  }
}

const BotController = {
  rollTimerId: null,
  fallbackTimerId: null,
  moveTimerId: null,

  clearTimers() {
    if (this.rollTimerId !== null) {
      clearTimeout(this.rollTimerId);
      this.rollTimerId = null;
    }
    if (this.fallbackTimerId !== null) {
      clearTimeout(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
    if (this.moveTimerId !== null) {
      clearTimeout(this.moveTimerId);
      this.moveTimerId = null;
    }
  },

  onTurnStart(botPlayer) {
    this.clearTimers();
    const expectedAttempt = GameState.rollAttempts;
    this.rollTimerId = setTimeout(() => {
      this.rollTimerId = null;
      if (GameState.currentTurn !== botPlayer.slot || !GameState.canRoll || GameState.isAnimating) return;
      if (GameState.rollAttempts !== expectedAttempt) return;

      const diceFrame = document.getElementById("diceFrame");
      if (diceFrame && diceFrame.contentWindow) {
        diceFrame.contentWindow.postMessage({ type: "TRIGGER_ROLL" }, "*");
      }
      this.fallbackTimerId = setTimeout(() => {
        this.fallbackTimerId = null;
        if (GameState.currentTurn === botPlayer.slot && GameState.canRoll && !GameState.isAnimating && GameState.rollAttempts === expectedAttempt) {
          handleDiceRolled(Math.floor(Math.random() * 6) + 1);
        }
      }, 2200);
    }, 650);
  },

  chooseMove(botPlayer, moves, delayMs = 650) {
    this.clearTimers();
    this.moveTimerId = setTimeout(() => {
      this.moveTimerId = null;
      if (GameState.currentTurn !== botPlayer.slot || GameState.validMoves.length === 0 || GameState.isAnimating) return;
      const totalRing = GameState.geometry.totalRing;

      const goalMoves = moves
        .filter((m) => m.action === "goal")
        .sort((a, b) => b.toPos - a.toPos);

      const kickMoves = moves
        .filter((m) => m.kicked)
        .sort((a, b) => {
          const victimAPos = GameState.players.at(a.kicked.playerSlot).pawns.at(a.kicked.pawnIdx);
          const victimBPos = GameState.players.at(b.kicked.playerSlot).pawns.at(b.kicked.pawnIdx);
          return victimBPos - victimAPos;
        });

      const trackMoves = moves
        .filter((m) => m.fromPos < totalRing)
        .sort((a, b) => b.fromPos - a.fromPos);

      const potteMoves = moves
        .filter((m) => m.fromPos >= totalRing)
        .sort((a, b) => a.fromPos - b.fromPos);

      const best =
        goalMoves.at(0) ||
        kickMoves.at(0) ||
        trackMoves.at(0) ||
        potteMoves.at(0) ||
        moves.at(0);

      executeMove(best);
    }, delayMs);
  }
};


/* ==========================================================================
   BLOCK 4 / 8: SVG-BRETT-RENDERER, POLYGON-GUIDES & WÜRFELFELD-HIGHLIGHT
   ========================================================================== */

const SVG_NS = new Array("http:", "", "www.w3.org", "2000", "svg").join("/");

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const pair of Object.entries(attrs)) {
    el.setAttribute(pair.at(0), pair.at(1));
  }
  return el;
}

function drawDirectionArrow(parent, x1, y1, x2, y2, color) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = 11;
  const spread = Math.PI / 6;

  parent.appendChild(svgEl("line", {
    x1, y1, x2, y2,
    stroke: color,
    "stroke-width": 4,
    "stroke-linecap": "round"
  }));

  const p1x = x2 - headLen * Math.cos(angle - spread);
  const p1y = y2 - headLen * Math.sin(angle - spread);
  const p2x = x2 - headLen * Math.cos(angle + spread);
  const p2y = y2 - headLen * Math.sin(angle + spread);

  parent.appendChild(svgEl("polygon", {
    points: x2 + "," + y2 + " " + p1x + "," + p1y + " " + p2x + "," + p2y,
    fill: color
  }));
}

function updateDiceFieldHighlight() {
  const diceBg = document.getElementById("diceFieldBg");
  if (!diceBg) return;
  const activePlayer = GameState.players.at(GameState.currentTurn);
  const shouldBlink = Boolean(
    activePlayer &&
    GameState.canRoll &&
    !GameState.isAnimating &&
    GameState.winnerSlot === null
  );

  if (shouldBlink) {
    diceBg.setAttribute("fill", activePlayer.color.color);
    diceBg.classList.add("field-bg-blink");
  } else {
    diceBg.setAttribute("fill", "white");
    diceBg.setAttribute("fill-opacity", "0.72");
    diceBg.classList.remove("field-bg-blink");
  }
}

function drawGeometryIntoSvg(svg, geo, playersList, isMini = false) {
  svg.innerHTML = "";
  const layerGuides = svgEl("g", { id: isMini ? "" : "layer-guides" });
  const layerLines = svgEl("g", { id: isMini ? "" : "layer-lines" });
  const layerFields = svgEl("g", { id: isMini ? "" : "layer-fields" });
  svg.append(layerGuides, layerLines, layerFields);

  if (!isMini) {
    svg.appendChild(svgEl("g", { id: "layer-pawns" }));
  }

  if (ShowPolygon === 1 && geo.polygonVertices && geo.polygonVertices.length > 0) {
    const ptsAttr = geo.polygonVertices.map((v) => v.x + "," + v.y).join(" ");
    layerGuides.appendChild(svgEl("polygon", {
      points: ptsAttr,
      fill: "none",
      stroke: "purple",
      "stroke-width": isMini ? 4 : 3,
      "stroke-dasharray": isMini ? "8 5" : "10 6",
      opacity: "0.75"
    }));
  }

  const cx = geo.diceCenter ? geo.diceCenter.x : 500;
  const cy = geo.diceCenter ? geo.diceCenter.y : 500;

  if (!isMini && geo.diceCircleRadius) {
    layerLines.appendChild(svgEl("circle", {
      id: "diceFieldBg",
      cx,
      cy,
      r: geo.diceCircleRadius,
      fill: "white",
      "fill-opacity": "0.72",
      stroke: "black",
      "stroke-width": 2.5,
      "stroke-dasharray": "6 4"
    }));
    const diceFrame = document.getElementById("diceFrame");
    if (diceFrame) {
      const pct = ((geo.diceCircleRadius * 2.0) / 1000) * 100;
      diceFrame.style.left = ((cx / 1000) * 100) + "%";
      diceFrame.style.top = ((cy / 1000) * 100) + "%";
      diceFrame.style.width = pct + "%";
      diceFrame.style.height = pct + "%";
    }
  }

  const r = geo.fieldRadius;
  const lineW = isMini ? 5 : 3.5;

  for (let i = 0; i < geo.totalRing; i++) {
    const a = geo.ring.at(i);
    const b = geo.ring.at((i + 1) % geo.totalRing);
    layerLines.appendChild(svgEl("line", {
      x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      stroke: "black", "stroke-width": lineW
    }));
  }

  geo.sectors.forEach((sec, sIdx) => {
    const pColor = playersList.at(sIdx).color.color;
    for (let g = 0; g < sec.goals.length - 1; g++) {
      const a = sec.goals.at(g);
      const b = sec.goals.at(g + 1);
      layerLines.appendChild(svgEl("line", {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        stroke: "black", "stroke-width": lineW * 0.85
      }));
    }

    if (!isMini) {
      drawDirectionArrow(
        layerLines,
        sec.arrow.x1,
        sec.arrow.y1,
        sec.arrow.x2,
        sec.arrow.y2,
        pColor
      );
    }
  });

  geo.ring.forEach((cell) => {
    const isStart = cell.isStartOf !== null;
    const fill = isStart ? playersList.at(cell.isStartOf).color.color : "white";
    layerFields.appendChild(svgEl("circle", {
      cx: cell.x, cy: cell.y,
      r: isStart ? r * 1.08 : r,
      fill,
      stroke: "black",
      "stroke-width": isMini ? 3 : (isStart ? 3.5 : 2.5)
    }));
  });

  geo.sectors.forEach((sec, sIdx) => {
    const pColor = playersList.at(sIdx).color.color;
    sec.goals.forEach((gCell) => {
      layerFields.appendChild(svgEl("circle", {
        cx: gCell.x, cy: gCell.y, r: r * 0.96,
        fill: pColor, stroke: "black", "stroke-width": isMini ? 3 : 2.5
      }));
    });
    sec.depot.forEach((dCell) => {
      layerFields.appendChild(svgEl("circle", {
        cx: dCell.x, cy: dCell.y, r: r * 0.98,
        fill: pColor, stroke: "black", "stroke-width": isMini ? 3 : 2.5
      }));
    });
  });

  if (!isMini) {
    updateDiceFieldHighlight();
  }
}

function renderBoard() {
  const svg = document.getElementById("boardSvg");
  drawGeometryIntoSvg(svg, GameState.geometry, GameState.players, false);
  renderPawns();
}

/* ==========================================================================
   BLOCK 5 / 8: FIGUREN-RENDERER, SPIELERLEISTE & PROTOKOLL-ANZEIGE
   ========================================================================== */

function getPawnCoordinates(playerSlot, pawnIdx, pos) {
  const geo = GameState.geometry;
  const sec = geo.sectors.at(playerSlot);
  if (pos === -1) return sec.depot.at(pawnIdx);
  if (pos >= geo.totalRing) return sec.goals.at(pos - geo.totalRing);
  return geo.ring.at(relToGlobalRing(playerSlot, pos));
}

function renderPawns() {
  const layerPawns = document.getElementById("layer-pawns");
  if (!layerPawns || !GameState.geometry) return;
  layerPawns.innerHTML = "";

  const r = GameState.geometry.fieldRadius;
  const totalRing = GameState.geometry.totalRing;
  const fontSize = Math.round(r * 1.95);
  const baseStrokeW = Math.max(2, r * 0.13);
  const glyphY = -r * 0.125;
  const activePlayer = GameState.players.at(GameState.currentTurn);
  const canInteract = activePlayer && isLocalControlled(activePlayer) && !GameState.isAnimating;

  GameState.players.forEach((player) => {
    if (player.type === "empty") return;

    player.pawns.forEach((pos, pawnIdx) => {
      const coord = getPawnCoordinates(player.slot, pawnIdx, pos);
      const isColoredField = pos <= 0 || pos >= totalRing;
      const move = canInteract && player.slot === GameState.currentTurn
        ? GameState.validMoves.find((m) => m.pawnIdx === pawnIdx)
        : null;

      const group = svgEl("g", {
        transform: "translate(" + coord.x + ", " + coord.y + ")",
        class: move ? "pawn-hit" : ""
      });

      if (move) {
        group.appendChild(svgEl("circle", {
          cx: 0,
          cy: 0,
          r: r * 0.96,
          fill: "gold",
          stroke: "black",
          "stroke-width": 2.5,
          class: "field-bg-blink"
        }));
        group.addEventListener("click", () => executeMove(move));
      }

      if (isColoredField) {
        const isLightColor = player.color.color === "yellow" || player.color.color === "silver";
        const haloGlyph = svgEl("text", {
          x: 0,
          y: glyphY,
          "font-size": fontSize,
          fill: "none",
          stroke: isLightColor ? "black" : "white",
          "stroke-width": baseStrokeW * 2.35,
          "stroke-opacity": "0.92",
          class: "pawn-glyph"
        });
        haloGlyph.textContent = "\u{265F}";
        group.appendChild(haloGlyph);
      }

      const glyph = svgEl("text", {
        x: 0,
        y: glyphY,
        "font-size": fontSize,
        fill: player.color.color,
        stroke: player.color.stroke,
        "stroke-width": baseStrokeW,
        class: "pawn-glyph"
      });
      glyph.textContent = "\u{265F}";

      group.appendChild(glyph);
      layerPawns.appendChild(group);
    });
  });

  updateDiceFieldHighlight();
}

function renderPlayersBar() {
  const bar = document.getElementById("playersBar");
  bar.innerHTML = "";
  GameState.players.forEach((p) => {
    if (p.type === "empty") return;
    const chip = document.createElement("div");
    chip.className = "player-chip" + (p.slot === GameState.currentTurn ? " active" : "");
    chip.style.borderColor = p.slot === GameState.currentTurn ? p.color.color : "dimgray";

    const dot = document.createElement("span");
    dot.className = "player-dot";
    dot.style.background = p.color.color;

    const label = document.createElement("span");
    label.textContent = p.name;

    const score = document.createElement("span");
    score.className = "player-score";
    const inGoal = GameState.geometry ? countPawnsInGoal(p) : 0;
    score.textContent = inGoal + "/4";

    chip.append(dot, label, score);
    bar.appendChild(chip);
  });
}

function appendColorizedLogText(container, text) {
  container.innerHTML = "";
  const colorMap = new Map();
  PLAYER_PALETTE.forEach((c) => colorMap.set(c.name, c.textColor || c.color));

  const namesPattern = PLAYER_PALETTE.map((c) => c.name).join("|");
  const regex = new RegExp("\\b(" + namesPattern + ")\\b", "g");

  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const word = match.at(1);
    const span = document.createElement("strong");
    span.textContent = word;
    span.style.color = colorMap.get(word) || "white";
    container.appendChild(span);
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderLogs() {
  const latestText = document.getElementById("logLatestText");
  const latestBadge = document.getElementById("logLatestBadge");
  const toggleLabel = document.getElementById("logToggleLabel");
  const history = document.getElementById("logHistory");
  const panel = document.getElementById("logPanel");

  if (GameState.logs.length === 0) return;

  const top = GameState.logs.at(0);
  appendColorizedLogText(latestText, top.text);
  latestBadge.style.background = top.color.color;

  const isOpen = panel.classList.contains("open");
  const arrowChar = isOpen ? "\u{25B2}" : "\u{25BC}";
  toggleLabel.textContent = arrowChar + " Verlauf (" + GameState.logs.length + ")";

  history.innerHTML = "";
  GameState.logs.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "log-entry";

    const badge = document.createElement("span");
    badge.className = "log-badge";
    badge.style.background = entry.color.color;

    const txt = document.createElement("span");
    appendColorizedLogText(txt, "[" + entry.time + "] " + entry.text);

    row.append(badge, txt);
    history.appendChild(row);
  });
}


/* ==========================================================================
   BLOCK 6 / 8: WÜRFEL-BRIDGE & P2P-NETZWERK (4-STELLIGER RAUM-CODE)
   ========================================================================== */

function isLocalControlled(player) {
  if (!player) return false;
  if (Network.role === "client" || Network.hostConn !== null) {
    return Boolean(Network.myPeerId && player.type === "human-remote" && player.peerId === Network.myPeerId);
  }
  if (player.type === "human-local") return true;
  if (player.type === "human-remote" && player.peerId === Network.myPeerId) return true;
  return false;
}

function syncDiceState() {
  const diceFrame = document.getElementById("diceFrame");
  const quickRollBtn = document.getElementById("quickRollBtn");
  const activePlayer = GameState.players.at(GameState.currentTurn);
  const interactive = Boolean(
    activePlayer &&
    GameState.canRoll &&
    !GameState.isAnimating &&
    GameState.winnerSlot === null &&
    isLocalControlled(activePlayer)
  );

  if (quickRollBtn) {
    quickRollBtn.disabled = !interactive;
    quickRollBtn.style.background = interactive && activePlayer ? activePlayer.color.color : "";
    quickRollBtn.style.borderColor = interactive && activePlayer ? activePlayer.color.color : "";
    quickRollBtn.classList.toggle("quick-roll-blink", interactive);
  }

  if (diceFrame && diceFrame.contentWindow) {
    diceFrame.contentWindow.postMessage({
      type: "SYNC_DICE",
      interactive,
      accentColor: activePlayer ? activePlayer.color.color : "orange",
      muted: SoundManager.muted
    }, "*");
  }
}

window.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "DICE_ROLL_START") {
    SoundManager.play("dice-roll");
  } else if (data.type === "DICE_ROLLED") {
    const activePlayer = GameState.players.at(GameState.currentTurn);
    if (!activePlayer) return;
    if (Network.isHostOrLocal()) {
      if (activePlayer.type === "human-local") {
        TurnTimer.resetActivity();
        handleDiceRolled(data.value, false);
      } else if (activePlayer.type === "bot") {
        handleDiceRolled(data.value, false);
      }
    } else if (isLocalControlled(activePlayer)) {
      GameState.canRoll = false;
      syncDiceState();
      Network.sendToHost({ type: "CLIENT_ROLLED", value: data.value });
    }
  } else if (data.type === "DICE_READY") {
    syncDiceState();
  }
});

function updateRoomHeaderBadge(roomNumber) {
  const badge = document.getElementById("headerRoomBadge");
  if (!badge) return;
  if (roomNumber) {
    badge.textContent = "Raum: " + roomNumber;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

const Network = {
  peer: null,
  role: "local",
  roomNumber: null,
  myPeerId: null,
  connections: new Array(),
  hostConn: null,
  heartbeatId: null,
  lastSeenMap: new Map(),
  lastHostSeen: 0,

  isHostOrLocal() {
    return this.role === "local" || this.role === "host";
  },

  startHeartbeat() {
    this.stopHeartbeat();
    this.lastHostSeen = Date.now();
    this.heartbeatId = setInterval(() => {
      const now = Date.now();
      if (this.role === "host") {
        const stalePeers = new Array();
        this.connections.forEach((c) => {
          const last = this.lastSeenMap.get(c.peer) || now;
          if (!c.open || (now - last) > 6000) {
            stalePeers.push(c.peer);
          } else {
            try { c.send({ type: "PING" }); } catch (_) { stalePeers.push(c.peer); }
          }
        });
        stalePeers.forEach((pid) => this.handlePeerDisconnect(pid));
      } else if (this.role === "client") {
        if (!this.hostConn || !this.hostConn.open || (now - this.lastHostSeen) > 6500) {
          this.handleHostDisconnect();
        } else {
          try { this.hostConn.send({ type: "PING" }); } catch (_) { this.handleHostDisconnect(); }
        }
      }
    }, 2000);
  },

  stopHeartbeat() {
    if (this.heartbeatId !== null) {
      clearInterval(this.heartbeatId);
      this.heartbeatId = null;
    }
  },

  hostRoom() {
    if (typeof Peer === "undefined") {
      alert("PeerJS konnte nicht geladen werden.");
      return;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
    }

    const fourDigits = String(Math.floor(1000 + Math.random() * 9000));
    const fullPeerId = "ludo3468-" + fourDigits;
    this.roomNumber = fourDigits;
    this.peer = new Peer(fullPeerId);
    this.role = "host";
    this.connections = new Array();
    this.lastSeenMap.clear();

    const status = document.getElementById("roomStatusText");
    if (status) status.textContent = "Öffne Raum " + fourDigits + "...";

    this.peer.on("open", (id) => {
      this.myPeerId = id;
      updateRoomHeaderBadge(fourDigits);
      this.startHeartbeat();
      if (status) status.textContent = "Raum-Nr.: " + fourDigits + " (offen für Mitspieler)";

      if (!LobbySlots.some((s) => s.type === "human-remote")) {
        const candidate = LobbySlots.find((s) => s.slot >= 1 && s.type !== "empty");
        if (candidate) {
          candidate.type = "human-remote";
          candidate.name = "Online-Platz";
          renderLobbySlots();
        }
      }
    });

    this.peer.on("error", (err) => {
      if (status) status.textContent = "Verbindungsfehler: " + err.type;
    });

    this.peer.on("connection", (conn) => {
      this.connections.push(conn);
      this.lastSeenMap.set(conn.peer, Date.now());
      conn.on("data", (msg) => {
        this.lastSeenMap.set(conn.peer, Date.now());
        this.handleHostMessage(conn, msg);
      });
      conn.on("close", () => this.handlePeerDisconnect(conn.peer));
      conn.on("error", () => this.handlePeerDisconnect(conn.peer));
    });
  },

  handlePeerDisconnect(peerId) {
    this.lastSeenMap.delete(peerId);
    const wasTracked = this.connections.some((c) => c.peer === peerId) ||
      LobbySlots.some((s) => s.peerId === peerId) ||
      GameState.players.some((p) => p.peerId === peerId);
    if (!wasTracked) return;

    this.connections = this.connections.filter((c) => c.peer !== peerId);
    const lobbySlot = LobbySlots.find((s) => s.peerId === peerId);
    if (lobbySlot) {
      lobbySlot.peerId = null;
      lobbySlot.name = "Online-Platz";
      renderLobbySlots();
    }

    const activeSlot = GameState.players.find((p) => p.peerId === peerId && p.type === "human-remote");
    if (activeSlot) {
      const botNumber = GameState.players.filter((p) => p.type === "bot").length + 1;
      const oldName = activeSlot.name;
      activeSlot.type = "bot";
      activeSlot.peerId = null;
      activeSlot.name = "Bot " + botNumber + " (" + oldName + ")";

      addLog(activeSlot.color, GAME_TEXTS.playerLeftBot(activeSlot.color.name, oldName));
      renderPlayersBar();

      if (GameState.currentTurn === activeSlot.slot && GameState.winnerSlot === null) {
        TurnTimer.stop();
        if (GameState.canRoll) BotController.onTurnStart(activeSlot);
        else if (GameState.validMoves.length > 0) BotController.chooseMove(activeSlot, GameState.validMoves);
      }
      this.broadcastState();
    }
  },


/* ==========================================================================
   BLOCK 7 / 8: CLIENT-VERBINDUNG & HOST-NACHRICHTEN (INKL. HOST-MIGRATION)
   ========================================================================== */

  joinRoom(code, playerName) {
    if (typeof Peer === "undefined") {
      alert("PeerJS konnte nicht geladen werden.");
      return;
    }
    const cleanDigits = String(code).replace(/\D/g, "").slice(0, 4);
    const status = document.getElementById("roomStatusText");
    if (cleanDigits.length !== 4) {
      if (status) status.textContent = "Bitte genau 4 Ziffern eingeben (z.B. 4821)!";
      return;
    }

    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
    }

    TurnTimer.stop();
    GameState.canRoll = false;
    GameState.validMoves = new Array();
    this.roomNumber = cleanDigits;
    this.peer = new Peer();
    this.role = "client";
    setClientLobbyLocked(true);
    syncDiceState();
    renderPawns();
    if (status) status.textContent = "Verbinde mit Raum " + cleanDigits + "...";

    this.peer.on("error", (err) => {
      if (status) status.textContent = "Raum " + cleanDigits + " nicht gefunden (" + err.type + ")";
      setClientLobbyLocked(false);
      this.role = "local";
    });

    this.peer.on("open", (id) => {
      this.myPeerId = id;
      this.connectToHostRoom(cleanDigits, (playerName || "").trim());
    });
  },

  connectToHostRoom(cleanDigits, playerName) {
    const status = document.getElementById("roomStatusText");
    this.hostConn = this.peer.connect("ludo3468-" + cleanDigits, { reliable: true });

    this.hostConn.on("open", () => {
      updateRoomHeaderBadge(cleanDigits);
      this.startHeartbeat();
      if (status) status.textContent = "Verbunden mit Raum " + cleanDigits + " – warte auf Platz...";
      this.hostConn.send({
        type: "JOIN_REQUEST",
        peerId: this.myPeerId,
        name: playerName || ""
      });
    });

    this.hostConn.on("data", (msg) => {
      this.lastHostSeen = Date.now();
      if (msg.type === "PING") {
        try { this.hostConn.send({ type: "PONG" }); } catch (_) {}
        return;
      }
      if (msg.type === "DICE_ROLL_VISUAL") {
        triggerRemoteDiceVisual(msg.value);
      } else if (msg.type === "JOIN_ACCEPTED") {
        SelectedBoardCount = msg.boardCount || SelectedBoardCount;
        if (Array.isArray(msg.slots)) LobbySlots = msg.slots;
        renderBoardPreviews();
        renderLobbySlots();
        initIdlePreviewBoard();
        setClientLobbyLocked(true);
        if (status) {
          status.textContent = "Im Raum " + cleanDigits + " dabei als " + msg.colorName + " (" + msg.assignedName + ") – warte auf Spielstart...";
        }
        syncDiceState();
      } else if (msg.type === "LOBBY_SYNC") {
        SelectedBoardCount = msg.boardCount || SelectedBoardCount;
        if (Array.isArray(msg.slots)) LobbySlots = msg.slots;
        renderBoardPreviews();
        renderLobbySlots();
        initIdlePreviewBoard();
        setClientLobbyLocked(true);
      } else if (msg.type === "JOIN_FULL") {
        if (status) status.textContent = "Raum " + cleanDigits + " ist voll (kein Online-Platz frei)!";
        setClientLobbyLocked(false);
        this.role = "local";
      } else if (msg.type === "PLAY_SOUND") {
        SoundManager.play(msg.sound, true);
      } else if (msg.type === "STATE_SYNC") {
        const prevTurn = GameState.currentTurn;
        const prevCanRoll = GameState.canRoll;
        const prevAttempts = GameState.rollAttempts;
        Object.assign(GameState, msg.state);
        GameState.geometry = buildBoardGeometry(GameState.boardCount);
        document.getElementById("lobbyModal").classList.add("hidden");
        renderBoard();
        renderPlayersBar();
        renderLogs();
        syncDiceState();

        const activePlayer = GameState.players.at(GameState.currentTurn);
        if (GameState.winnerSlot !== null || !activePlayer || activePlayer.type === "bot") {
          TurnTimer.stop();
          TurnTimer.remainingSec = TURN_TIMEOUT_SEC;
          TurnTimer.updateUI();
        } else if (prevTurn !== GameState.currentTurn || prevCanRoll !== GameState.canRoll || prevAttempts !== GameState.rollAttempts || TurnTimer.intervalId === null) {
          TurnTimer.start(activePlayer);
        }
      }
    });

    this.hostConn.on("close", () => this.handleHostDisconnect());
    this.hostConn.on("error", () => this.handleHostDisconnect());
  },
  promoteToHostWithRetry(roomDigits, mySavedName, attempt = 0) {
    const status = document.getElementById("roomStatusText");
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
    }

    const newPeer = new Peer("ludo3468-" + roomDigits);
    this.peer = newPeer;
    this.role = "host";
    this.connections = new Array();
    this.hostConn = null;
    this.lastSeenMap.clear();

    newPeer.on("error", (err) => {
      if (err && err.type === "unavailable-id" && attempt < 6) {
        setTimeout(() => this.promoteToHostWithRetry(roomDigits, mySavedName, attempt + 1), 1500);
      } else if (status) {
        status.textContent = "Host-Übernahme Fehler: " + (err ? err.type : "unbekannt");
      }
    });

    newPeer.on("open", (id) => {
      this.myPeerId = id;
      setClientLobbyLocked(false);
      updateRoomHeaderBadge(roomDigits);
      this.startHeartbeat();
      if (status) status.textContent = "Raum-Nr.: " + roomDigits + " (als Host übernommen)";

      const hostSlots = GameState.players.filter((p) => p.type === "human-local");
      hostSlots.forEach((hs) => {
        const botNumber = GameState.players.filter((p) => p.type === "bot").length + 1;
        const oldName = hs.name;
        hs.type = "bot";
        hs.peerId = null;
        hs.name = "Bot " + botNumber + " (" + oldName + ")";
        addLog(hs.color, GAME_TEXTS.playerLeftBot(hs.color.name, oldName));
      });

      const mySlot = GameState.players.find((p) => p.type === "human-remote" && p.peerId === this.oldClientPeerId);
      if (mySlot) {
        mySlot.type = "human-local";
        mySlot.peerId = null;
        mySlot.name = mySavedName;
      }

      GameState.players.forEach((p) => {
        if (p.type === "human-remote") {
          p.peerId = null;
        }
      });

      renderPlayersBar();
      renderPawns();
      syncDiceState();

      const activeSlot = GameState.players.at(GameState.currentTurn);
      if (activeSlot && GameState.winnerSlot === null) {
        TurnTimer.stop();
        if (activeSlot.type === "bot") {
          if (GameState.canRoll) BotController.onTurnStart(activeSlot);
          else if (GameState.validMoves.length > 0) BotController.chooseMove(activeSlot, GameState.validMoves);
        } else {
          TurnTimer.start(activeSlot);
        }
      }
      this.broadcastState();
    });

    newPeer.on("connection", (conn) => {
      this.connections.push(conn);
      this.lastSeenMap.set(conn.peer, Date.now());
      conn.on("data", (msg) => {
        this.lastSeenMap.set(conn.peer, Date.now());
        this.handleHostMessage(conn, msg);
      });
      conn.on("close", () => this.handlePeerDisconnect(conn.peer));
      conn.on("error", () => this.handlePeerDisconnect(conn.peer));
    });
  },

  handleHostDisconnect() {
    if (this.role !== "client" || !this.roomNumber) return;
    this.stopHeartbeat();
    const status = document.getElementById("roomStatusText");

    if (!GameState.players || GameState.players.length === 0 || GameState.currentTurn < 0) {
      if (status) status.textContent = "Verbindung zu Raum " + this.roomNumber + " getrennt.";
      setClientLobbyLocked(false);
      this.role = "local";
      return;
    }

    const remotePlayers = GameState.players.filter((p) => p.type === "human-remote" && p.peerId);
    const firstRemote = remotePlayers.at(0);
    const roomDigits = this.roomNumber;

    if (firstRemote && firstRemote.peerId === this.myPeerId) {
      this.oldClientPeerId = this.myPeerId;
      this.promoteToHostWithRetry(roomDigits, firstRemote.name, 0);
    } else {
      const me = GameState.players.find((p) => p.peerId === this.myPeerId);
      const myName = me ? me.name : "";
      setTimeout(() => {
        if (this.role === "client") {
          this.connectToHostRoom(roomDigits, myName);
        }
      }, 2000);
    }
  },

  handleHostMessage(conn, msg) {
    if (msg.type === "PING") {
      try { conn.send({ type: "PONG" }); } catch (_) {}
      return;
    }
    if (msg.type === "PONG") return;

    if (msg.type === "JOIN_REQUEST") {
      let openSlot = GameState.players.find((s) => s.type === "human-remote" && !s.peerId && GameState.currentTurn >= 0);
      if (openSlot) {
        openSlot.peerId = msg.peerId;
        if (msg.name) openSlot.name = msg.name;
        renderPlayersBar();
        this.broadcastState();
        return;
      }

      openSlot = LobbySlots.find((s) => s.type === "human-remote" && !s.peerId);
      if (!openSlot) {
        openSlot = LobbySlots.find((s) => s.slot >= 1 && (s.type === "bot" || s.type === "empty"));
        if (openSlot) openSlot.type = "human-remote";
      }
      if (openSlot) {
        openSlot.peerId = msg.peerId;
        openSlot.name = msg.name || ("Spieler " + (openSlot.slot + 1));
        renderLobbySlots();
        conn.send({
          type: "JOIN_ACCEPTED",
          colorName: openSlot.color.name,
          assignedName: openSlot.name,
          boardCount: SelectedBoardCount,
          slots: LobbySlots
        });
        this.broadcastLobby();
      } else {
        conn.send({ type: "JOIN_FULL" });
      }
    } else if (msg.type === "CLIENT_ROLLED") {
      const activePlayer = GameState.players.at(GameState.currentTurn);
      if (activePlayer && activePlayer.peerId === conn.peer) {
        TurnTimer.resetActivity();
        handleDiceRolled(msg.value, true);
      }
    } else if (msg.type === "CLIENT_MOVE") {
      const activePlayer = GameState.players.at(GameState.currentTurn);
      if (activePlayer && activePlayer.peerId === conn.peer && msg.move) {
        TurnTimer.resetActivity();
        const validMatch = GameState.validMoves.find(
          (m) => m.pawnIdx === msg.move.pawnIdx && m.toPos === msg.move.toPos
        );
        if (validMatch) executeMove(validMatch);
      }
    }
  },

  sendToHost(payload) {
    if (this.hostConn && this.hostConn.open) this.hostConn.send(payload);
  },

  broadcastDiceRoll(value, excludePeerId = null) {
    if (this.role !== "host") return;
    this.connections.forEach((c) => {
      if (c.open && c.peer !== excludePeerId) {
        c.send({ type: "DICE_ROLL_VISUAL", value });
      }
    });
  },

  broadcastSound(eventName) {
    if (this.role !== "host") return;
    this.connections.forEach((c) => {
      if (c.open) c.send({ type: "PLAY_SOUND", sound: eventName });
    });
  },

  broadcastLobby() {
    if (this.role !== "host") return;
    this.connections.forEach((c) => {
      if (c.open) c.send({ type: "LOBBY_SYNC", boardCount: SelectedBoardCount, slots: LobbySlots });
    });
  },

  broadcastState() {
    if (this.role !== "host") return;
    const snapshot = {
      boardCount: GameState.boardCount,
      players: GameState.players,
      currentTurn: GameState.currentTurn,
      diceValue: GameState.diceValue,
      rollAttempts: GameState.rollAttempts,
      canRoll: GameState.canRoll,
      validMoves: GameState.validMoves,
      logs: GameState.logs,
      winnerSlot: GameState.winnerSlot
    };
    this.connections.forEach((c) => {
      if (c.open) c.send({ type: "STATE_SYNC", state: snapshot });
    });
  }
};


/* ==========================================================================
   BLOCK 8 / 8: LOBBY-STEUERUNG, CLIENT-SPERRE & INITIALISIERUNG
   ========================================================================== */

let SelectedBoardCount = 4;
let LobbySlots = createDefaultSlots(4);

function formatShortBuildDate(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "";
  const datePart = dateObj.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
  const timePart = dateObj.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit"
  });
  return "Version: " + datePart + " · " + timePart;
}

function formatFileDate(rawHeader) {
  if (!rawHeader) return null;
  const d = new Date(rawHeader);
  if (Number.isNaN(d.getTime())) return String(rawHeader);
  return d.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

async function inspectRealFile(fileName) {
  const isLocalFile = window.location.protocol === "file:";
  const url = isLocalFile ? fileName : (fileName + "?chk=" + Date.now());
  const res = await fetch(url, { cache: "no-store" });
  const lastModRaw = res.headers.get("Last-Modified");
  const buf = await res.arrayBuffer();
  let hashHex = "";
  if (window.crypto && window.crypto.subtle) {
    const digest = await window.crypto.subtle.digest("SHA-256", buf);
    hashHex = Array.from(new Uint8Array(digest))
      .slice(0, 4)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return {
    bytes: buf.byteLength,
    hash: hashHex,
    lastModRaw,
    lastModDate: lastModRaw ? new Date(lastModRaw) : null
  };
}

async function logVersionAndFileDates() {
  const buildEl = document.getElementById("headerBuildTime");
  const lobbyVerEl = document.getElementById("lobbyVersionTag");
  const isLocalFile = window.location.protocol === "file:";

  if (document.fonts && document.fonts.load) {
    try {
      const faces = await document.fonts.load('24px "LudoFont"', "\u265F");
      console.log("[LUDO] LudoFont Status: " + (faces.length > 0 ? "GELADEN (" + faces[0].status + ")" : "NICHT GELADEN"));
    } catch (err) {
      console.log("[LUDO] LudoFont Fehler: " + err);
    }
  }

  const files = new Array("ludo3468.html", "ludo3468.js", "ludofont.ttf", "dice.html", "dice.js");
  let latestDate = null;

  for (const fileName of files) {
    try {
      const info = await inspectRealFile(fileName);
      if (info.lastModDate && !Number.isNaN(info.lastModDate.getTime())) {
        if (!latestDate || info.lastModDate > latestDate) {
          latestDate = info.lastModDate;
        }
      }
      const dateStr = formatFileDate(info.lastModRaw) || (fileName === "ludo3468.html" ? formatFileDate(document.lastModified) : "kein Header");
      console.log("[LUDO] " + fileName + " -> " + info.bytes + " Bytes | SHA256: " + info.hash + " | Stand: " + dateStr);
    } catch (err) {
      console.log("[LUDO] " + fileName + " -> nicht lesbar (" + err + ")");
    }
  }

  if (latestDate) {
    const versionText = formatShortBuildDate(latestDate);
    if (buildEl) buildEl.textContent = versionText;
    if (lobbyVerEl) lobbyVerEl.textContent = versionText;
  } else if (isLocalFile) {
    const localDate = new Date(document.lastModified);
    const labelText = formatShortBuildDate(localDate) + " (lokal)";
    if (buildEl) buildEl.textContent = labelText;
    if (lobbyVerEl) lobbyVerEl.textContent = labelText;
  }
}

function setClientLobbyLocked(locked) {
  const startBtn = document.getElementById("startGameBtn");
  const hostBtn = document.getElementById("hostOnlineBtn");
  if (startBtn) startBtn.disabled = Boolean(locked);
  if (hostBtn) hostBtn.disabled = Boolean(locked);

  document.querySelectorAll("#slotList input, #slotList select").forEach((el) => {
    el.disabled = Boolean(locked);
  });
  document.querySelectorAll("#boardPreviews .preview-card").forEach((card) => {
    card.style.pointerEvents = locked ? "none" : "auto";
    card.style.opacity = locked && !card.classList.contains("selected") ? "0.45" : "1";
  });
}

function renumberBotNames() {
  let botNum = 0;
  LobbySlots.forEach((s) => {
    if (s.type === "bot") {
      botNum += 1;
      if (!s.name || s.name.startsWith("Spieler ") || s.name.startsWith("Bot ") || s.name === "Online-Platz") {
        s.name = "Bot " + botNum;
      }
    } else if (s.name && s.name.startsWith("Bot ")) {
      s.name = s.type === "human-remote" ? "Online-Platz" : ("Spieler " + (s.slot + 1));
    }
  });
}
function renderBoardPreviews() {
  const container = document.getElementById("boardPreviews");
  container.innerHTML = "";
  const counts = new Array(3, 4, 6, 8);

  counts.forEach((count) => {
    const card = document.createElement("div");
    card.className = "preview-card" + (count === SelectedBoardCount ? " selected" : "");

    const miniSvg = svgEl("svg", { viewBox: "0 0 1000 1000" });
    const miniGeo = buildBoardGeometry(count);
    const miniPlayers = createDefaultSlots(count);
    drawGeometryIntoSvg(miniSvg, miniGeo, miniPlayers, true);

    const label = document.createElement("span");
    label.textContent = count + " Spieler";

    card.append(miniSvg, label);
    card.addEventListener("click", () => {
      if (Network.role === "client") return;
      SelectedBoardCount = count;
      LobbySlots = createDefaultSlots(count);
      renderBoardPreviews();
      renderLobbySlots();
      initIdlePreviewBoard();
      Network.broadcastLobby();
    });
    container.appendChild(card);
  });
}

function renderLobbySlots() {
  renumberBotNames();
  const list = document.getElementById("slotList");
  list.innerHTML = "";
  LobbySlots.forEach((slotObj, idx) => {
    const row = document.createElement("div");
    row.className = "slot-item";

    const dot = document.createElement("span");
    dot.className = "player-dot";
    dot.style.background = slotObj.color.color;

    const colorLabel = document.createElement("strong");
    colorLabel.textContent = slotObj.color.name;
    colorLabel.style.color = slotObj.color.textColor || slotObj.color.color;

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = slotObj.name;
    nameInput.addEventListener("input", (e) => {
      LobbySlots.at(idx).name = e.target.value || ("Spieler " + (idx + 1));
      Network.broadcastLobby();
    });

    const typeSelect = document.createElement("select");
    const opts = new Array(
      new Array("human-local", "Lokal"),
      new Array("human-remote", "Online-Platz"),
      new Array("bot", "Bot (KI)"),
      new Array("empty", "Leer")
    );
    opts.forEach((pair) => {
      const opt = document.createElement("option");
      opt.value = pair.at(0);
      opt.textContent = pair.at(1);
      if (slotObj.type === pair.at(0)) opt.selected = true;
      typeSelect.appendChild(opt);
    });
    typeSelect.addEventListener("change", (e) => {
      LobbySlots.at(idx).type = e.target.value;
      renderLobbySlots();
      Network.broadcastLobby();
    });

    row.append(dot, colorLabel, nameInput, typeSelect);
    list.appendChild(row);
  });

  if (Network.role === "client") setClientLobbyLocked(true);
}

function initIdlePreviewBoard() {
  TurnTimer.stop();
  GameState.boardCount = SelectedBoardCount;
  GameState.geometry = buildBoardGeometry(SelectedBoardCount);
  GameState.players = LobbySlots.map((p) => {
    return Object.assign({}, p, { pawns: new Array(-1, -1, -1, -1) });
  });
  GameState.currentTurn = -1;
  GameState.diceValue = null;
  GameState.validMoves = new Array();
  GameState.canRoll = false;
  GameState.isAnimating = false;
  GameState.winnerSlot = null;

  renderBoard();
  renderPlayersBar();
  syncDiceState();
}

function initLudoApp() {
  SoundManager.init();
  renderBoardPreviews();
  renderLobbySlots();
  initIdlePreviewBoard();
  logVersionAndFileDates();

  const joinCodeInput = document.getElementById("joinCodeInput");
  if (joinCodeInput) {
    joinCodeInput.addEventListener("input", () => {
      const hasInput = joinCodeInput.value.trim().length > 0;
      const startBtn = document.getElementById("startGameBtn");
      if (startBtn && Network.role !== "host") {
        startBtn.disabled = hasInput || Network.role === "client";
      }
    });
  }

  document.getElementById("soundToggleBtn").addEventListener("click", () => SoundManager.toggle());
  document.getElementById("quickRollBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    const diceFrame = document.getElementById("diceFrame");
    if (diceFrame && diceFrame.contentWindow) diceFrame.contentWindow.postMessage({ type: "TRIGGER_ROLL" }, "*");
  });
  document.getElementById("logHeader").addEventListener("click", () => {
    document.getElementById("logPanel").classList.toggle("open");
    renderLogs();
  });
  document.getElementById("openLobbyBtn").addEventListener("click", () => {
    document.getElementById("lobbyModal").classList.remove("hidden");
  });
  document.getElementById("closeLobbyBtn").addEventListener("click", () => {
    document.getElementById("lobbyModal").classList.add("hidden");
  });
  document.getElementById("hostOnlineBtn").addEventListener("click", () => Network.hostRoom());
  document.getElementById("joinOnlineBtn").addEventListener("click", () => {
    const code = document.getElementById("joinCodeInput").value;
    const name = document.getElementById("joinNameInput").value;
    Network.joinRoom(code, name);
  });
  document.getElementById("startGameBtn").addEventListener("click", () => {
    if (Network.role === "client") return;
    document.getElementById("lobbyModal").classList.add("hidden");
    startNewMatch(SelectedBoardCount, LobbySlots);
    Network.broadcastState();
  });
}

if (document.readyState !== "loading") {
  initLudoApp();
} else {
  window.addEventListener("DOMContentLoaded", initLudoApp);
}
