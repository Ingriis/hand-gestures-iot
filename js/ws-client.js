import { CONFIG } from "./config.js";

export const WS_URL = "wss://vehiculo-iot-ingrid.duckdns.org/ws/vehicles/1";
const MAX_RECONNECT_ATTEMPTS = 5;

export class WsClient {
  constructor({ onStatus = () => {}, onMessage = () => {}, onError = () => {}, onDisconnect = () => {} } = {}) {
    this.onStatus = onStatus;
    this.onMessage = onMessage;
    this.onError = onError;
    this.onDisconnect = onDisconnect;
    this.socket = null;
    this.manualClose = true;
    this.reconnectAttempt = 0;
    this.reconnectTimer = 0;
    this.connected = false;
  }

  connect() {
    this.manualClose = false;
    this.reconnectAttempt = 0;
    clearTimeout(this.reconnectTimer);
    this.#open();
  }

  #open() {
    if (this.manualClose || this.socket?.readyState === WebSocket.OPEN || this.socket?.readyState === WebSocket.CONNECTING) return;
    this.onStatus("Conectando…");
    try { this.socket = new WebSocket(WS_URL); }
    catch (error) { this.onError(error); this.#scheduleReconnect(); return; }
    this.socket.addEventListener("open", () => {
      this.connected = true;
      this.reconnectAttempt = 0;
      this.onStatus("Conectado · escucha WSS");
    });
    this.socket.addEventListener("message", event => this.#handleMessage(event.data));
    this.socket.addEventListener("error", () => this.onError(new Error("Error en la conexión WSS.")));
    this.socket.addEventListener("close", event => {
      const wasConnected = this.connected;
      this.connected = false;
      this.onStatus(`Desconectado (${event.code})`);
      if (wasConnected || !this.manualClose) this.onDisconnect(`WSS cerrado (${event.code})`);
      this.#scheduleReconnect();
    });
  }

  #handleMessage(raw) {
    let message;
    try { message = JSON.parse(raw); }
    catch { this.onError(new Error("Mensaje WSS ignorado: JSON inválido.")); return; }
    const vehicleId = message.type === "initial_state"
      ? message.state?.id_vehiculo
      : (message.id_vehiculo ?? message.state?.id_vehiculo);
    if (Number(vehicleId) !== CONFIG.vehicleId) return;
    if (!["initial_state", "movement"].includes(message.type)) return;
    this.onMessage(message);
  }

  #scheduleReconnect() {
    if (this.manualClose || this.reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) return;
    const delay = Math.min(1000 * 2 ** this.reconnectAttempt, 16000);
    this.reconnectAttempt++;
    this.onStatus(`Reconexión en ${delay / 1000}s (${this.reconnectAttempt}/${MAX_RECONNECT_ATTEMPTS})`);
    this.reconnectTimer = setTimeout(() => this.#open(), delay);
  }

  disconnect() {
    const wasConnected = this.connected;
    this.manualClose = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = 0;
    this.socket?.close(1000, "Cierre solicitado por usuario");
    this.socket = null;
    this.connected = false;
    if (wasConnected) this.onDisconnect("WSS desconectado manualmente");
    this.onStatus("Desconectado");
  }
}
