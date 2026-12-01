import { CONFIG } from "./config.js";
import { getHandSide, getFingerState } from "./gesture-engine.js";

export const ui = {
  video: document.querySelector("#cameraVideo"),
  canvas: document.querySelector("#landmarkCanvas"),
  stage: document.querySelector("#cameraStage"),
  cameraStatus: document.querySelector("#cameraStatus"),
  modelStatus: document.querySelector("#modelStatus"),
  leftHandStatus: document.querySelector("#leftHandStatus"),
  rightHandStatus: document.querySelector("#rightHandStatus"),
  handCount: document.querySelector("#handCount"),
  gestureStatus: document.querySelector("#gestureStatus"),
  commandStatus: document.querySelector("#commandStatus"),
  calibrationStatus: document.querySelector("#calibrationStatus"),
  calibrationProgress: document.querySelector("#calibrationProgress"),
  confirmStatus: document.querySelector("#confirmStatus"),
  confirmProgress: document.querySelector("#confirmProgress"),
  apiStatus: document.querySelector("#apiStatus"),
  wsStatus: document.querySelector("#wsStatus"),
  rdsStatus: document.querySelector("#rdsStatus"),
  httpStatus: document.querySelector("#httpStatus"),
  lastEvent: document.querySelector("#lastEvent"),
  activityLog: document.querySelector("#activityLog"),
  safetyNotice: document.querySelector("#safetyNotice"),
  startButton: document.querySelector("#startCamera"),
  stopButton: document.querySelector("#stopCamera"),
  calibrateButton: document.querySelector("#calibrate"),
  invertHandsButton: document.querySelector("#invertHands"),
  connectWsButton: document.querySelector("#connectWs"),
  armButton: document.querySelector("#armToggle"),
  stopActionButton: document.querySelector("#stopAction"),
};

let handSidesInverted = false;

export function toggleHandSides() {
  handSidesInverted = !handSidesInverted;
  ui.invertHandsButton.textContent = handSidesInverted ? "Restaurar manos" : "Invertir manos";
  ui.invertHandsButton.setAttribute("aria-pressed", String(handSidesInverted));
  return handSidesInverted;
}

export function extractHands(result) {
  const detected = (result.landmarks ?? []).map((landmarks, index) => ({
    landmarks,
    index,
    rawSide: getHandSide(result, index, CONFIG.cameraInputMirrored),
    imageX: landmarks.length === 21 ? (landmarks[0].x + landmarks[9].x) / 2 : null,
  }));

  // The current webcam appears to deliver a mirrored stream. Support either
  // stream orientation, since CSS mirroring does not alter MediaPipe input.
  if (detected.length === 2 && detected.every(hand => Number.isFinite(hand.imageX))) {
    const leftIsLowerX = CONFIG.cameraInputMirrored;
    const [leftIndex, rightIndex] = (detected[0].imageX < detected[1].imageX) === leftIsLowerX
      ? [0, 1]
      : [1, 0];
    detected[leftIndex].side = "left";
    detected[rightIndex].side = "right";
  } else {
    for (const hand of detected) {
      // Assign a lone hand by its half of the raw image; near center, use
      // MediaPipe's handedness as a fallback.
      hand.side = Number.isFinite(hand.imageX) && Math.abs(hand.imageX - 0.5) > 0.08
        ? ((hand.imageX > 0.5) !== CONFIG.cameraInputMirrored ? "left" : "right")
        : hand.rawSide ?? "unknown";
    }
  }
  if (handSidesInverted) {
    for (const hand of detected) {
      if (hand.side === "left") hand.side = "right";
      else if (hand.side === "right") hand.side = "left";
    }
  }
  return detected.map(({ landmarks, side, index }) => ({ landmarks, side, index }));
}

export function drawLandmarks(canvas, result) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width = Math.max(1, canvas.clientWidth);
  const height = canvas.height = Math.max(1, canvas.clientHeight);
  ctx.clearRect(0, 0, width, height);
  const links = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  const hands = extractHands(result);
  hands.forEach(({ landmarks, side }, index) => {
    const hue = side === "left" ? 154 : side === "right" ? 188 : 42;
    ctx.lineWidth = Math.max(2, width / 280);
    ctx.strokeStyle = `hsl(${hue} 90% 68%)`;
    for (const [a, b] of links) {
      ctx.beginPath();
      ctx.moveTo(landmarks[a].x * width, landmarks[a].y * height);
      ctx.lineTo(landmarks[b].x * width, landmarks[b].y * height);
      ctx.stroke();
    }
    landmarks.forEach((point, pointIndex) => {
      ctx.beginPath();
      ctx.arc(point.x * width, point.y * height, pointIndex % 4 === 0 ? 4.2 : 3.1, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${hue} 100% 77%)`;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#081018";
      ctx.stroke();
    });
    const wrist = landmarks[0];
    ctx.font = "700 14px system-ui, sans-serif";
    ctx.fillStyle = `hsl(${hue} 100% 80%)`;
    const label = side === "left" ? "IZQUIERDA" : side === "right" ? "DERECHA" : `MANO ${index + 1}`;
    ctx.fillText(label, wrist.x * width + 8, wrist.y * height - 10);
  });
  return hands;
}

export function updateHands(hands) {
  const leftHand = hands.find(hand => hand.side === "left");
  const rightHand = hands.find(hand => hand.side === "right");
  const left = Boolean(leftHand);
  const right = Boolean(rightHand);
  const unknown = hands.some(hand => hand.side === "unknown");
  ui.leftHandStatus.textContent = left ? fingerSummary(leftHand.landmarks) : unknown ? "Mano detectada · lateralidad incierta" : "No detectada";
  ui.rightHandStatus.textContent = right ? fingerSummary(rightHand.landmarks) : unknown ? "Mano detectada · lateralidad incierta" : "No detectada";
  const count = Math.min(hands.length, 2);
  ui.handCount.textContent = `${count} / 2`;
  return { left, right, count };
}

function fingerSummary(landmarks) {
  const state = getFingerState(landmarks);
  if (!state) return "Detectada · puntos no válidos";
  if (state.openPalm) return "Palma abierta · DETENER";
  const { thumb, index, middle } = state.extended;
  const finger = (name, extended) => `${name} ${extended ? "arriba" : "cerrado"}`;
  return `21 pts · ${finger("Pulgar", thumb)} · ${finger("índice", index)} · ${finger("medio", middle)}`;
}

export function highlightMovement(commandId = null) {
  document.querySelectorAll(".movement-list [data-command-id]").forEach(item => {
    const active = Number(item.dataset.commandId) === commandId;
    item.classList.toggle("is-active", active);
    if (active) item.setAttribute("aria-current", "true");
    else item.removeAttribute("aria-current");
  });
}

export function logActivity(message, level = "info") {
  const entry = document.createElement("li");
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  entry.dataset.level = level;
  entry.textContent = `${time} · ${message}`;
  ui.activityLog.prepend(entry);
  while (ui.activityLog.children.length > 60) ui.activityLog.lastElementChild.remove();
}
