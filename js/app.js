import { CONFIG } from "./config.js";
import { Camera } from "./camera.js";
import { HandTracker } from "./hand-tracker.js";
import { getGestureCandidate, makeCalibrationSample, combineCalibrationSamples } from "./gesture-engine.js?v=sonido";
import { ApiClient, API_CONTRACT } from "./api-client.js?v=sonido";
import { WsClient } from "./ws-client.js";
import { CommandController } from "./command-controller.js?v=stop-sin-rearme";
import { drawLandmarks, extractHands, highlightMovement, logActivity, toggleHandSides, ui, updateHands } from "./ui.js";

const camera = new Camera(ui.video);
const tracker = new HandTracker();
const api = new ApiClient();
const calibration = { left: null, right: null };
let frameHandle = 0;
let lastVideoTime = -1;
let lastInferenceAt = 0;
let starting = false;
let autoArmPending = false;
let latestHands = [];
let calibrationCapture = null;
let vehicleReportedConnected = null;
let lastControllerMessage = "";
let lastTwinHttpResponse = null;
let confirmCandidateId = null;
let confirmCandidateAt = 0;

function updateConfirmFeedback(candidate, now) {
  if (candidate.kind === "stop") {
    ui.confirmProgress.value = CONFIG.gestures.stableMs;
    ui.confirmStatus.textContent = "DETENER · prioridad inmediata";
    return;
  }
  if (candidate.kind !== "command") {
    confirmCandidateId = null;
    confirmCandidateAt = 0;
    ui.confirmProgress.value = 0;
    ui.confirmStatus.textContent = candidate.kind === "neutral" ? "Postura neutral" : "Gesto no fiable";
    return;
  }
  const id = String(candidate.commandId);
  if (id !== confirmCandidateId) {
    confirmCandidateId = id;
    confirmCandidateAt = now;
  }
  const elapsed = Math.min(CONFIG.gestures.stableMs, Math.max(0, now - confirmCandidateAt));
  ui.confirmProgress.value = elapsed;
  if (!controller.armed) ui.confirmStatus.textContent = "Control desarmado · sin envío";
  else if (elapsed >= CONFIG.gestures.stableMs) ui.confirmStatus.textContent = "Gesto confirmado · enviando";
  else ui.confirmStatus.textContent = `Mantén el gesto · ${((CONFIG.gestures.stableMs - elapsed) / 1000).toFixed(1)} s`;
}

const ws = new WsClient({
  onStatus: status => {
    ui.wsStatus.textContent = status;
    ui.wsStatus.className = status.startsWith("Conectado") ? "service-ok" : "service-unknown";
    refreshArmControl();
    logActivity(`WSS · ${status}`, status.startsWith("Conectado") ? "success" : "info");
  },
  onMessage: message => handleWsMessage(message),
  onError: error => {
    ui.wsStatus.textContent = `Error · ${error.message}`;
    ui.wsStatus.className = "service-error";
    logActivity(`WSS · ${error.message}`, "error");
    if (controller.armed) void controller.connectionLost("Error WSS");
  },
  onDisconnect: reason => {
    vehicleReportedConnected = null;
    if (controller.armed || controller.activeCommandId !== null) void controller.connectionLost(reason);
    refreshArmControl();
  },
});

const controller = new CommandController(api, state => {
  updateControlUi(state);
});

function setModelStatus(value) { ui.modelStatus.textContent = value; }

function formatEvent(message) {
  const state = message.type === "initial_state" ? message.state : message;
  const name = safeText(state?.comando, "sin comando");
  const id = Number.isInteger(state?.id_comando) ? `#${state.id_comando}` : "";
  const time = safeText(state?.timestamp ?? state?.fecha_actualizacion, "sin hora");
  const origin = message.type === "movement" ? ` · ${safeText(message.origin, "origen desconocido")}` : "";
  return `${message.type}${origin} · ${name} ${id} · ${time}`;
}

function safeText(value, fallback) {
  if (typeof value === "string" && value.length) return value.slice(0, 100);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return fallback;
}

function handleWsMessage(message) {
  const state = message.type === "initial_state" ? message.state : message;
  if (typeof state?.conectado === "boolean" || state?.conectado === 0 || state?.conectado === 1) {
    vehicleReportedConnected = state.conectado === true || state.conectado === 1;
  }
  logActivity(`WSS recibió ${formatEvent(message)}`, "success");
  if (vehicleReportedConnected === true && controller.armed) {
    controller.disarm("WSS reporta la unidad conectada; envío desarmado por seguridad.");
    logActivity("La unidad reporta conectado=true; control remoto bloqueado.", "error");
  }
  refreshArmControl();
}

function refreshArmControl() {
  if (controller.armed) {
    ui.armButton.disabled = false;
    ui.armButton.textContent = "Deshabilitar control remoto";
    return;
  }
  const bothCalibrated = Boolean(calibration.left && calibration.right);
  const disconnected = vehicleReportedConnected === false;
  const canArm = ws.connected && bothCalibrated && disconnected && camera.active && !calibrationCapture && !document.hidden;
  if (autoArmPending && canArm) {
    autoArmPending = false;
    controller.arm({ wsConnected: true, calibrated: true });
    return;
  }
  ui.armButton.disabled = !canArm;
  ui.armButton.textContent = "Habilitar control remoto";
}

function updateControlUi(state) {
  const modePill = document.querySelector(".mode-pill");
  modePill.textContent = state.armed ? "REST · ARMADO" : state.state === "ERROR" ? "ERROR · DESARMADO" : "REST · DESARMADO";
  ui.armButton.textContent = state.armed ? "Deshabilitar control remoto" : "Habilitar control remoto";
  if (state.candidate && state.requestedCommand === undefined && state.state !== "ENVIANDO") {
    const candidate = state.candidate;
    if (candidate.kind === "command") {
      const name = COMMAND_NAMES[candidate.commandId] ?? `command_id ${candidate.commandId}`;
      ui.commandStatus.textContent = state.armed ? `Mantén 0.5 s · ${name}` : `Detectado · ${name}`;
    } else if (candidate.kind === "stop") {
      ui.commandStatus.textContent = state.armed ? "DETENER prioritario" : "DETENER detectado · desarmado";
    } else if (candidate.kind === "ambiguous" || candidate.kind === "lost") {
      ui.commandStatus.textContent = candidate.reason ?? "Sin seguimiento fiable";
    } else if (candidate.kind === "neutral") {
      ui.commandStatus.textContent = "Ninguno";
    }
  }
  if (state.requestedCommand !== undefined) {
    const command = COMMAND_NAMES[state.requestedCommand] ?? `command_id ${state.requestedCommand}`;
    ui.commandStatus.textContent = state.http
      ? `HTTP ${state.http.status} aceptó ${command} · no confirma ejecución`
      : state.state === "ENVIANDO" ? `Enviando ${command}…` : command;
  }
  if (state.http) {
    ui.apiStatus.textContent = "Conectada";
    ui.apiStatus.className = "service-ok";
    if (state.http !== lastTwinHttpResponse && state.requestedCommand !== undefined) {
      lastTwinHttpResponse = state.http;
      const command = COMMAND_NAMES[state.requestedCommand];
      if (command && window.parent !== window) {
        window.parent.postMessage({ type: "control-iot-command", command }, "https://ingriis.github.io");
      }
    }
  }
  if (state.error) {
    ui.apiStatus.textContent = "Error en endpoint de movimientos";
    ui.apiStatus.className = "service-error";
  }
  if (state.message && state.message !== lastControllerMessage) {
    lastControllerMessage = state.message;
    ui.safetyNotice.textContent = state.message;
    logActivity(state.message, state.error ? "error" : "info");
  }
  refreshArmControl();
}

const COMMAND_NAMES = Object.freeze({
  1: "AVANZAR",
  2: "RETROCEDER",
  5: "SUBIR_HORQUILLAS",
  6: "BAJAR_HORQUILLAS",
  8: "LUCES",
  9: "DETENER",
  11: "SONIDO",
  13: "AVANZAR_IZQUIERDA",
  14: "AVANZAR_DERECHA",
  15: "RETROCEDER_IZQUIERDA",
  16: "RETROCEDER_DERECHA",
});

function captureCalibration(hands) {
  if (!calibrationCapture) return;
  calibrationCapture.frames++;
  for (const side of ["left", "right"]) {
    const hand = hands.find(candidate => candidate.side === side);
    const sample = hand && makeCalibrationSample(hand.landmarks);
    if (sample && calibrationCapture.samples[side].length < CONFIG.gestures.calibrationSamples) {
      calibrationCapture.samples[side].push(sample);
    }
  }
  const done = ["left", "right"].every(side => calibrationCapture.samples[side].length >= CONFIG.gestures.calibrationSamples);
  if (done) {
    calibration.left = combineCalibrationSamples(calibrationCapture.samples.left);
    calibration.right = combineCalibrationSamples(calibrationCapture.samples.right);
    calibrationCapture = null;
    ui.calibrationProgress.value = 32;
    ui.calibrationStatus.textContent = "Calibradas · izquierda y derecha";
    ui.gestureStatus.textContent = "Neutral calibrado · ambas manos";
    ui.safetyNotice.textContent = autoArmPending
      ? "Calibración completa. Armado automático en cuanto WSS reporte la unidad desconectada."
      : "Calibración completa. Habilita el control remoto cuando quieras operar.";
    logActivity("Calibración neutral completada para izquierda y derecha.", "success");
    refreshArmControl();
    return;
  }
  if (calibrationCapture.frames >= CONFIG.gestures.maxCalibrationFrames) {
    calibrationCapture = null;
    ui.calibrationStatus.textContent = "Incompleta · vuelve a calibrar";
    ui.gestureStatus.textContent = "Calibración incompleta · muestra ambas manos";
    logActivity("Calibración cancelada: no se mantuvieron ambas manos en cuadro.", "error");
    return;
  }
  const leftCount = calibrationCapture.samples.left.length;
  const rightCount = calibrationCapture.samples.right.length;
  ui.calibrationProgress.value = leftCount + rightCount;
  ui.calibrationStatus.textContent = `Izq ${leftCount}/16 · der ${rightCount}/16`;
  ui.confirmStatus.textContent = "Calibrando · mantén ambas manos quietas";
  ui.confirmProgress.value = 0;
  ui.gestureStatus.textContent = `Calibrando neutral · I ${leftCount}/${CONFIG.gestures.calibrationSamples}, D ${rightCount}/${CONFIG.gestures.calibrationSamples}`;
}

function clearOverlay() {
  const context = ui.canvas.getContext("2d");
  context.clearRect(0, 0, ui.canvas.width, ui.canvas.height);
  latestHands = [];
  updateHands([]);
}

function processFrame(now) {
  if (!camera.active) return;
  frameHandle = requestAnimationFrame(processFrame);
  if (ui.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || ui.video.currentTime === lastVideoTime) return;
  if (now - lastInferenceAt < 1000 / CONFIG.mediapipe.maxInferenceFps) return;
  lastVideoTime = ui.video.currentTime;
  lastInferenceAt = now;
  try {
    const result = tracker.detect(ui.video, now);
    const drawnHands = drawLandmarks(ui.canvas, result);
    latestHands = drawnHands;
    updateHands(drawnHands);
    captureCalibration(drawnHands);
    if (!calibrationCapture) {
      const candidate = getGestureCandidate(drawnHands, calibration);
      updateConfirmFeedback(candidate, now);
      highlightMovement(candidate.kind === "command" ? candidate.commandId : candidate.kind === "stop" ? CONFIG.commands.STOP : null);
      ui.gestureStatus.textContent = candidate.gesture ?? candidate.reason ?? "Neutral";
      if (candidate.kind === "command") {
        ui.commandStatus.textContent = COMMAND_NAMES[candidate.commandId] ?? `command_id ${candidate.commandId}`;
      } else if (candidate.kind === "stop") {
        ui.commandStatus.textContent = "DETENER prioritario";
      } else if (candidate.reason) {
        ui.commandStatus.textContent = candidate.reason;
      } else if (candidate.kind === "neutral") {
        ui.commandStatus.textContent = "Ninguno";
      }
      controller.update(candidate, now);
    }
  } catch (error) {
    ui.cameraStatus.textContent = `Error de detección: ${error.message}`;
    logActivity(`Detector falló: ${error.message}`, "error");
    closeCamera();
  }
}

async function closeCamera() {
  autoArmPending = false;
  if (controller.armed || controller.activeCommandId !== null) {
    void controller.connectionLost("Cámara cerrada");
  } else {
    controller.disarm("Cámara cerrada; envío desarmado.");
  }
  cancelAnimationFrame(frameHandle);
  frameHandle = 0;
  calibrationCapture = null;
  calibration.left = null;
  calibration.right = null;
  camera.stop();
  tracker.close();
  ui.stage.classList.remove("is-live");
  ui.cameraStatus.textContent = "Cámara apagada";
  setModelStatus("Modelo sin cargar");
  ui.startButton.disabled = false;
  ui.calibrateButton.disabled = true;
  ui.gestureStatus.textContent = "Esperando cámara";
  ui.commandStatus.textContent = "Ninguno";
  ui.calibrationProgress.value = 0;
  ui.calibrationStatus.textContent = "Calibración pendiente";
  ui.confirmProgress.value = 0;
  ui.confirmStatus.textContent = "Control desarmado";
  confirmCandidateId = null;
  confirmCandidateAt = 0;
  highlightMovement(null);
  clearOverlay();
  refreshArmControl();
}

async function startCamera() {
  if (starting || camera.active) return;
  starting = true;
  ui.startButton.disabled = true;
  ui.cameraStatus.textContent = "Solicitando permiso de cámara…";
  try {
    await camera.start();
    ui.stage.classList.add("is-live");
    ui.cameraStatus.textContent = "Cámara activa · procesamiento local";
    try {
      await api.sendPowerOn();
      logActivity("ENCENDER_AUTO enviado al iniciar la cámara.", "success");
    } catch (error) {
      logActivity(`No se pudo enviar ENCENDER_AUTO: ${error.message}`, "error");
    }
    await tracker.initialize(setModelStatus);
    autoArmPending = true;
    ui.safetyNotice.textContent = "Calibra ambas manos para habilitar el armado automático.";
    ui.calibrateButton.disabled = false;
    lastVideoTime = -1;
    lastInferenceAt = 0;
    frameHandle = requestAnimationFrame(processFrame);
    logActivity("Cámara y detector activos; hasta dos manos, 21 puntos por mano.", "success");
  } catch (error) {
    camera.stop();
    tracker.close();
    ui.stage.classList.remove("is-live");
    ui.cameraStatus.textContent = `No se pudo iniciar: ${error.message}`;
    setModelStatus("Error de cámara/modelo");
    ui.startButton.disabled = false;
    logActivity(`No se pudo iniciar la cámara: ${error.message}`, "error");
  } finally { starting = false; }
}

ui.startButton.addEventListener("click", startCamera);
ui.stopButton.addEventListener("click", () => {
  if (camera.active || starting || ui.stage.classList.contains("is-live")) void closeCamera();
  else void controller.emergencyStop();
});
ui.calibrateButton.addEventListener("click", () => {
  if (controller.armed || controller.activeCommandId !== null) {
    void controller.setLocal("Calibración iniciada · control desarmado");
  }
  calibrationCapture = { frames: 0, samples: { left: [], right: [] } };
  ui.calibrationProgress.value = 0;
  ui.calibrationStatus.textContent = "Izq 0/16 · der 0/16";
  ui.confirmProgress.value = 0;
  ui.confirmStatus.textContent = "Calibrando · mantén ambas manos quietas";
  ui.gestureStatus.textContent = "Mantén ambas manos neutrales y visibles…";
  logActivity("Calibración iniciada: mantén ambas manos neutrales por un segundo.");
});
ui.invertHandsButton.addEventListener("click", () => {
  const inverted = toggleHandSides();
  calibration.left = null;
  calibration.right = null;
  calibrationCapture = null;
  ui.calibrationProgress.value = 0;
  ui.calibrationStatus.textContent = "Lateralidad cambiada · recalibra";
  ui.confirmProgress.value = 0;
  ui.confirmStatus.textContent = "Recalibra antes de armar";
  ui.gestureStatus.textContent = "Lateralidad cambiada · recalibra ambas manos";
  ui.safetyNotice.textContent = inverted
    ? "Etiquetas invertidas manualmente. Comprueba izquierda/derecha y recalibra antes de armar."
    : "Etiquetas automáticas restauradas. Comprueba izquierda/derecha y recalibra antes de armar.";
  if (controller.armed || controller.activeCommandId !== null) {
    void controller.connectionLost("Cambio de lateralidad");
  }
  refreshArmControl();
  logActivity(inverted ? "Etiquetas izquierda/derecha invertidas manualmente." : "Etiquetas automáticas restauradas.", "info");
});
ui.armButton.addEventListener("click", () => {
  autoArmPending = false;
  if (controller.armed) {
    void controller.setLocal("Envío REST desarmado manualmente.");
    return;
  }
  try {
    if (vehicleReportedConnected !== false) throw new Error("WSS debe reportar conectado=false para esta práctica sin hardware.");
    controller.arm({ wsConnected: ws.connected, calibrated: Boolean(calibration.left && calibration.right) });
    logActivity("Envío REST armado explícitamente. No se enviará nada hasta un gesto estable.", "error");
  } catch (error) {
    ui.safetyNotice.textContent = error.message;
    logActivity(error.message, "error");
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (camera.active) void closeCamera();
    if (ws.connected) ws.disconnect();
  } else {
    ws.connect();
  }
});
window.addEventListener("pagehide", () => {
  if (camera.active) void closeCamera();
  ws.disconnect();
});

async function readService(path, label, target) {
  try {
    const response = await fetch(`${API_CONTRACT.baseUrl}${path}`, { signal: AbortSignal.timeout(API_CONTRACT.timeoutMs) });
    const body = await response.json();
    const available = response.ok && body.status === "available";
    target.textContent = available ? label : "No disponible";
    target.className = available ? "service-ok" : "service-error";
  } catch {
    target.textContent = "Sin verificar";
    target.className = "service-error";
  }
}
void readService("/health", "Conectada", ui.apiStatus);
void readService("/health/database", "Activo · conectado", ui.rdsStatus);
ui.wsStatus.textContent = "Conectando automáticamente…";
ws.connect();
logActivity("REST seleccionado. El control inicia desarmado.");
refreshArmControl();
