import { CONFIG } from "./config.js?v=sonido";

// This client intentionally exposes one REST operation only.
export const API_CONTRACT = Object.freeze({
  baseUrl: "https://vehiculo-iot-ingrid.duckdns.org",
  vehicleId: 1,
  commandsPath: vehicleId => `/vehicles/${vehicleId}/commands`,
  movementPath: vehicleId => `/vehicles/${vehicleId}/movements`,
  movementMethod: "POST",
  movementBody: commandId => ({ command_id: commandId }),
  timeoutMs: 8000,
});

const ENABLED_COMMAND_IDS = new Set([
  CONFIG.commands.ADVANCE,
  CONFIG.commands.REVERSE,
  CONFIG.commands.RAISE_FORKS,
  CONFIG.commands.LOWER_FORKS,
  CONFIG.commands.LIGHTS,
  CONFIG.commands.SOUND,
  CONFIG.commands.STOP,
  CONFIG.commands.ADVANCE_LEFT,
  CONFIG.commands.ADVANCE_RIGHT,
  CONFIG.commands.REVERSE_LEFT,
  CONFIG.commands.REVERSE_RIGHT,
]);

export class ApiClient {
  constructor({ baseUrl = API_CONTRACT.baseUrl, vehicleId = API_CONTRACT.vehicleId } = {}) {
    this.baseUrl = baseUrl;
    this.vehicleId = vehicleId;
  }

  async sendMovement(commandId, externalSignal, { allowPower = false } = {}) {
    if (!Number.isInteger(commandId) || (!allowPower && !ENABLED_COMMAND_IDS.has(commandId))) {
      throw new TypeError(`command_id ${commandId} no pertenece al catálogo activo integrado.`);
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new DOMException("Tiempo de espera REST agotado", "TimeoutError")), API_CONTRACT.timeoutMs);
    const relayAbort = () => controller.abort(externalSignal.reason ?? new DOMException("Solicitud cancelada", "AbortError"));
    externalSignal?.addEventListener("abort", relayAbort, { once: true });
    try {
      const response = await fetch(`${this.baseUrl}${API_CONTRACT.movementPath(this.vehicleId)}`, {
        method: API_CONTRACT.movementMethod,
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(API_CONTRACT.movementBody(commandId)),
        signal: controller.signal,
      });
      const text = await response.text();
      let body = null;
      if (text) {
        try { body = JSON.parse(text); }
        catch { throw new Error("Respuesta REST no es JSON válido."); }
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${safeErrorMessage(body)}`);
      return { status: response.status, body };
    } catch (error) {
      if (controller.signal.aborted && controller.signal.reason?.name === "TimeoutError") {
        throw new Error("Tiempo de espera REST agotado; abortar no garantiza cancelar el comando en el servidor.");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
      externalSignal?.removeEventListener("abort", relayAbort);
    }
  }

  async sendPowerOn(externalSignal) {
    const response = await fetch(`${this.baseUrl}${API_CONTRACT.commandsPath(this.vehicleId)}`, {
      headers: { "Accept": "application/json" },
      signal: externalSignal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}: no se pudo consultar el catálogo.`);
    const catalog = await response.json();
    const items = Array.isArray(catalog) ? catalog : (Array.isArray(catalog?.commands) ? catalog.commands : []);
    const command = items.find(item =>
      Number(item.activo) === 1 && ["ENCENDER_AUTO", "ENCENDER", "POWER"].includes(String(item.nombre).toUpperCase()));
    if (!command) throw new Error("El catálogo no contiene ENCENDER_AUTO activo.");
    const id = Number(command.id_comando ?? command.id);
    return this.sendMovement(id, externalSignal, { allowPower: true });
  }
}

function safeErrorMessage(body) {
  if (body && typeof body.detail === "string") return body.detail.slice(0, 220);
  if (Array.isArray(body?.detail)) return "Solicitud rechazada por validación.";
  return "el servidor rechazó el movimiento";
}
