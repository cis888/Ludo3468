// dice.js
"use strict";

/* ==========================================================================
   EIGENSTÄNDIGER WÜRFEL FÜR DAS ZENTRIERTE IFRAME (POSTMESSAGE-BRIDGE)
   ========================================================================== */

const DICE_SURFACE_COLOR = "Khaki";

const PIP_PATTERNS = new Array(
  null,
  Array.of(4),
  Array.of(2, 6),
  Array.of(2, 4, 6),
  Array.of(0, 2, 6, 8),
  Array.of(0, 2, 4, 6, 8),
  Array.of(0, 2, 3, 5, 6, 8)
);

const DiceState = {
  value: 6,
  interactive: false,
  isRolling: false,
  muted: false,
  accentColor: "red"
};

function renderFace(num) {
  const pips = document.querySelectorAll(".pip");
  const activeIndices = PIP_PATTERNS.at(num) || PIP_PATTERNS.at(1);
  pips.forEach((pip, idx) => {
    const isOn = activeIndices.includes(idx);
    pip.classList.toggle("on", isOn);
    pip.classList.toggle("six-color", isOn && num === 6);
  });
}

function updateButtonVisuals() {
  const btn = document.getElementById("diceBtn");
  if (!btn) return;
  document.documentElement.style.setProperty("--die-surface", DICE_SURFACE_COLOR);
  document.documentElement.style.setProperty("--accent", DiceState.accentColor);
  btn.classList.toggle("interactive", DiceState.interactive && !DiceState.isRolling);
  btn.classList.toggle("disabled", !DiceState.interactive || DiceState.isRolling);
}

function rollDice(forcedByHost = false) {
  if (DiceState.isRolling) return;
  if (!DiceState.interactive && !forcedByHost) return;

  DiceState.isRolling = true;
  DiceState.interactive = false;
  updateButtonVisuals();

  const btn = document.getElementById("diceBtn");
  btn.classList.add("rolling");

  window.parent.postMessage({ type: "DICE_ROLL_START" }, "*");

  let ticks = 0;
  const maxTicks = 8;
  const interval = setInterval(() => {
    ticks += 1;
    const tempVal = Math.floor(Math.random() * 6) + 1;
    renderFace(tempVal);

    if (ticks >= maxTicks) {
      clearInterval(interval);
      const finalVal = Math.floor(Math.random() * 6) + 1;
      DiceState.value = finalVal;
      DiceState.isRolling = false;
      btn.classList.remove("rolling");
      renderFace(finalVal);
      updateButtonVisuals();

      window.parent.postMessage({
        type: "DICE_ROLLED",
        value: finalVal
      }, "*");
    }
  }, 55);
}

function showRemoteRoll(targetVal) {
  if (!targetVal || targetVal < 1 || targetVal > 6) return;
  if (DiceState.isRolling) return;

  DiceState.isRolling = true;
  DiceState.interactive = false;
  updateButtonVisuals();

  const btn = document.getElementById("diceBtn");
  btn.classList.add("rolling");

  let ticks = 0;
  const maxTicks = 7;
  const interval = setInterval(() => {
    ticks += 1;
    const tempVal = Math.floor(Math.random() * 6) + 1;
    renderFace(tempVal);

    if (ticks >= maxTicks) {
      clearInterval(interval);
      DiceState.value = targetVal;
      DiceState.isRolling = false;
      btn.classList.remove("rolling");
      renderFace(targetVal);
      updateButtonVisuals();
    }
  }, 45);
}

window.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SYNC_DICE") {
    DiceState.interactive = Boolean(data.interactive);
    if (data.accentColor) DiceState.accentColor = data.accentColor;
    if (typeof data.muted === "boolean") DiceState.muted = data.muted;
    updateButtonVisuals();
  } else if (data.type === "TRIGGER_ROLL") {
    rollDice(true);
  } else if (data.type === "SHOW_REMOTE_ROLL") {
    showRemoteRoll(data.value);
  } else if (data.type === "SET_MUTED") {
    DiceState.muted = Boolean(data.muted);
  }
});

window.addEventListener("DOMContentLoaded", () => {
  document.documentElement.style.setProperty("--die-surface", DICE_SURFACE_COLOR);
  renderFace(6);
  updateButtonVisuals();

  document.getElementById("diceBtn").addEventListener("click", () => {
    rollDice(false);
  });

  window.parent.postMessage({ type: "DICE_READY" }, "*");
});
