import test from "node:test";
import assert from "node:assert/strict";
import { WsClient } from "../js/ws-client.js";

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static last = null;

  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.CONNECTING;
    this.listeners = new Map();
    MockWebSocket.last = this;
  }

  addEventListener(type, callback) {
    const entries = this.listeners.get(type) ?? [];
    entries.push(callback);
    this.listeners.set(type, entries);
  }

  emit(type, event = {}) {
    if (type === "open") this.readyState = MockWebSocket.OPEN;
    for (const callback of this.listeners.get(type) ?? []) callback(event);
  }

  close(code = 1000) {
    this.readyState = 3;
    this.emit("close", { code });
  }
}

test("WSS consume solo initial_state/movement del vehículo configurado", () => {
  const original = globalThis.WebSocket;
  globalThis.WebSocket = MockWebSocket;
  const received = [];
  const client = new WsClient({ onMessage: message => received.push(message) });
  try {
    client.connect();
    const socket = MockWebSocket.last;
    socket.emit("open");
    socket.emit("message", { data: JSON.stringify({ type: "initial_state", state: { id_vehiculo: 1 } }) });
    socket.emit("message", { data: JSON.stringify({ type: "movement", id_vehiculo: 1 }) });
    socket.emit("message", { data: JSON.stringify({ type: "movement", id_vehiculo: 2 }) });
    socket.emit("message", { data: JSON.stringify({ type: "heartbeat", id_vehiculo: 1 }) });
    assert.deepEqual(received.map(message => message.type), ["initial_state", "movement"]);
    client.disconnect();
  } finally {
    client.disconnect();
    globalThis.WebSocket = original;
  }
});

test("WSS ignora mensajes JSON malformados", () => {
  const original = globalThis.WebSocket;
  globalThis.WebSocket = MockWebSocket;
  const errors = [];
  const received = [];
  const client = new WsClient({ onError: error => errors.push(error), onMessage: message => received.push(message) });
  try {
    client.connect();
    MockWebSocket.last.emit("open");
    MockWebSocket.last.emit("message", { data: "{" });
    assert.equal(errors.length, 1);
    assert.equal(received.length, 0);
    client.disconnect();
  } finally {
    client.disconnect();
    globalThis.WebSocket = original;
  }
});
