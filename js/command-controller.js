import { CONFIG } from "./config.js";

export class CommandController {
  constructor(api, onUpdate = () => {}) {
    this.api = api;
    this.onUpdate = onUpdate;
    this.state = "DESARMADO";
    this.armed = false;
    this.activeCommandId = null;
    this.pendingKey = null;
    this.pendingAt = 0;
    this.invalidSince = null;
    this.requestController = null;
    this.requestVersion = 0;
    this.processing = false;
    this.stopPending = false;
    this.stopGestureLatched = false;
  }

  #publish(extra = {}) { this.onUpdate({ state: this.state, armed: this.armed, activeCommandId: this.activeCommandId, ...extra }); }

  startLocal() {
    if (this.armed) return;
    this.state = "LOCAL";
    this.#publish({ message: "Modo local activo; no se envían comandos." });
  }

  arm({ wsConnected, calibrated }) {
    if (!wsConnected) throw new Error("Conecta WSS antes de armar el envío REST.");
    if (!calibrated) throw new Error("Calibra ambas manos antes de armar el envío REST.");
    this.armed = true;
    this.state = "ARMADO";
    this.pendingKey = null;
    this.pendingAt = 0;
    this.invalidSince = null;
    this.stopGestureLatched = false;
    this.#publish({ message: "Envío REST armado; el primer POST validará la API." });
  }

  disarm(reason = "Control desarmado") {
    this.armed = false;
    this.pendingKey = null;
    this.pendingAt = 0;
    this.invalidSince = null;
    this.stopGestureLatched = false;
    this.requestVersion++;
    this.requestController?.abort();
    this.requestController = null;
    this.state = "DESARMADO";
    this.#publish({ message: reason });
  }

  async setLocal(reason = "Modo local; no se envían comandos.") {
    const shouldStop = this.armed && this.activeCommandId !== null;
    this.disarm(reason);
    this.state = "LOCAL";
    this.#publish({ message: reason });
    if (shouldStop) await this.#send(CONFIG.commands.STOP, "DETENER al cambiar a modo local", { bypassArm: true });
  }

  update(candidate, now = performance.now()) {
    this.#publish({ candidate });
    if (!this.armed || this.processing) return;

    if (candidate.kind === "stop") {
      if (!this.stopGestureLatched) {
        this.stopGestureLatched = true;
        this.#requestStop(candidate.gesture || "DETENER prioritario", true, false, true);
      }
      return;
    }
    this.stopGestureLatched = false;

    if (candidate.kind === "command") {
      this.invalidSince = null;
      const key = String(candidate.commandId);
      if (this.pendingKey !== key) {
        this.pendingKey = key;
        this.pendingAt = now;
        this.#publish({ candidate, message: `Estabilizando ${candidate.gesture}…` });
        return;
      }
      if (now - this.pendingAt < CONFIG.gestures.stableMs || this.requestController) return;
      if (this.activeCommandId === candidate.commandId) return;
      if (this.activeCommandId !== null) {
        this.#requestStop("Cambio de comando: STOP prioritario", true, false, true);
        return;
      }
      this.#send(candidate.commandId, candidate.gesture);
      return;
    }

    this.pendingKey = null;
    this.pendingAt = 0;
    const requiresSafetyStop = candidate.kind !== "neutral";
    if (!requiresSafetyStop && this.activeCommandId === null) {
      this.invalidSince = null;
      return;
    }
    if (this.invalidSince === null) this.invalidSince = now;
    const shouldStop = this.activeCommandId !== null || (requiresSafetyStop && this.armed);
    if (now - this.invalidSince >= CONFIG.gestures.trackingLossMs && shouldStop) {
      const reason = candidate.kind === "lost" ? "Seguimiento perdido · DETENER y rearme manual" : candidate.kind === "neutral" ? "Gesto neutral · DETENER" : "Gesto ambiguo · DETENER y rearme manual";
      const keepArmed = candidate.kind === "neutral";
      this.#requestStop(reason, true, !keepArmed, keepArmed);
    }
  }

  emergencyStop() {
    this.pendingKey = null;
    this.pendingAt = 0;
    if (!this.armed) {
      this.#publish({ message: "Parada local: el envío está desarmado." });
      return Promise.resolve({ sent: false, reason: "DESARMADO" });
    }
    return this.#requestStop("Botón DETENER", true, true);
  }

  connectionLost(reason = "WSS desconectado") {
    if (this.stopPending) return Promise.resolve({ sent: false, reason: "STOP de seguridad ya solicitado" });
    const shouldStop = this.armed || this.activeCommandId !== null;
    this.activeCommandId = null;
    this.disarm(`${reason} · envío desarmado; rearme manual requerido`);
    if (shouldStop) {
      this.stopPending = true;
      return this.#send(CONFIG.commands.STOP, "STOP de seguridad tras desconexión WSS", { bypassArm: true, leaveDisarmed: true })
        .finally(() => { this.stopPending = false; });
    }
    return Promise.resolve({ sent: false, reason: "No había comando activo" });
  }

  async #requestStop(label, immediate, disarmAfter = false, keepArmedAfterStop = false) {
    if (this.processing || this.stopPending) return { sent: false, reason: "STOP ya está pendiente" };
    this.processing = true;
    this.stopPending = true;
    try {
      if (immediate) {
        this.requestVersion++;
        this.requestController?.abort();
        this.requestController = null;
      }
      if (!this.armed && !this.activeCommandId) {
        this.#publish({ message: `${label} · solo local, envío desarmado.` });
        return { sent: false, reason: "DESARMADO" };
      }
      const result = await this.#send(CONFIG.commands.STOP, label, { bypassArm: true, leaveDisarmed: disarmAfter, keepArmedAfterStop });
      this.activeCommandId = null;
      if (disarmAfter) this.disarm(`${label} · rearme manual requerido`);
      return result;
    } finally {
      this.processing = false;
      this.stopPending = false;
    }
  }

  async #send(commandId, label, { bypassArm = false, leaveDisarmed = false, keepArmedAfterStop = false } = {}) {
    if (!bypassArm && !this.armed) return { sent: false, reason: "DESARMADO" };
    if (this.requestController && commandId !== CONFIG.commands.STOP) return { sent: false, reason: "Solicitud pendiente" };
    const version = ++this.requestVersion;
    const abortController = new AbortController();
    this.requestController = abortController;
    this.state = "ENVIANDO";
    this.#publish({ requestedCommand: commandId, message: `POST ${label}` });
    try {
      const result = await this.api.sendMovement(commandId, abortController.signal);
      if (version !== this.requestVersion) return { sent: false, reason: "Respuesta tardía ignorada" };
      this.activeCommandId = commandId === CONFIG.commands.STOP ? null : commandId;
      if (leaveDisarmed || (commandId === CONFIG.commands.STOP && !keepArmedAfterStop)) {
        this.armed = false;
        this.state = "DESARMADO";
      } else {
        this.state = this.armed ? "ARMADO" : "DESARMADO";
      }
      this.#publish({ requestedCommand: commandId, http: result, message: `HTTP ${result.status} · aceptación del servidor; no confirma ejecución física.` });
      return { sent: true, result };
    } catch (error) {
      if (version !== this.requestVersion) return { sent: false, reason: "Respuesta tardía ignorada" };
      this.activeCommandId = null;
      this.armed = false;
      this.state = "ERROR";
      this.#publish({ requestedCommand: commandId, error, message: `REST falló · ${error.message} · control desarmado` });
      return { sent: false, error };
    } finally {
      if (version === this.requestVersion) this.requestController = null;
      if (!this.armed && this.state === "ENVIANDO") this.state = "DESARMADO";
    }
  }
}
