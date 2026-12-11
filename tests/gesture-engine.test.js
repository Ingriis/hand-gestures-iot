import test from "node:test";
import assert from "node:assert/strict";
import { getGestureCandidate } from "../js/gesture-engine.js";

function hand(side, { thumb = "closed", fingers = [] } = {}) {
  const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7 }));
  points[0] = { x: 0.5, y: 0.8 };
  points[5] = { x: 0.36, y: 0.56 };
  points[9] = { x: 0.5, y: 0.5 };
  points[13] = { x: 0.62, y: 0.56 };
  points[17] = { x: 0.72, y: 0.58 };
  for (const [mcp, pip, tip] of [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]) {
    points[mcp] = { x: points[mcp].x, y: mcp === 9 ? 0.5 : 0.56 };
    points[pip] = { x: points[mcp].x, y: 0.7 };
    points[tip] = { x: 0.5, y: 0.74 };
  }
  for (const finger of fingers) {
    const [mcp, pip, tip] = ({ index: [5, 6, 8], middle: [9, 10, 12], ring: [13, 14, 16], pinky: [17, 18, 20] })[finger];
    points[pip] = { x: points[mcp].x, y: 0.38 };
    points[tip] = { x: points[mcp].x, y: 0.2 };
  }
  points[2] = { x: 0.62, y: 0.72 };
  points[3] = { x: 0.65, y: thumb === "down" ? 0.82 : 0.62 };
  points[4] = thumb === "up" ? { x: 0.63, y: 0.5 }
    : thumb === "down" ? { x: 0.78, y: 0.92 }
      : { x: 0.53, y: 0.78 };
  return { side, landmarks: points };
}

test("la mano izquierda controla avance y retroceso con pulgar", () => {
  assert.equal(getGestureCandidate([hand("left", { thumb: "up" })]).commandId, 1);
  assert.equal(getGestureCandidate([hand("left", { thumb: "down" })]).commandId, 2);
});

test("las diagonales usan la combinación de ambas manos", () => {
  assert.equal(getGestureCandidate([hand("left", { thumb: "up" }), hand("right", { fingers: ["index"] })]).commandId, 13);
  assert.equal(getGestureCandidate([hand("left", { thumb: "up" }), hand("right", { fingers: ["index", "middle"] })]).commandId, 14);
  assert.equal(getGestureCandidate([hand("left", { thumb: "down" }), hand("right", { fingers: ["index"] })]).commandId, 15);
  assert.equal(getGestureCandidate([hand("left", { thumb: "down" }), hand("right", { fingers: ["index", "middle"] })]).commandId, 16);
});

test("un gesto de horquilla con la mano derecha sola se conserva", () => {
  assert.equal(getGestureCandidate([hand("right", { fingers: ["index"] })]).commandId, 5);
  assert.equal(getGestureCandidate([hand("right", { fingers: ["index", "middle"] })]).commandId, 6);
});

test("el pulgar arriba de la derecha activa luces", () => {
  assert.equal(getGestureCandidate([hand("right", { thumb: "up" })]).commandId, 8);
});

test("el pulgar abajo derecho activa sonido y el izquierdo conserva retroceso", () => {
  assert.equal(getGestureCandidate([hand("right", { thumb: "down" })]).commandId, 11);
  assert.equal(getGestureCandidate([hand("left", { thumb: "down" })]).commandId, 2);
});

test("la palma abierta activa STOP inmediato", () => {
  const open = hand("right", { thumb: "up", fingers: ["index", "middle", "ring", "pinky"] });
  const candidate = getGestureCandidate([open]);
  assert.equal(candidate.kind, "stop");
  assert.equal(candidate.commandId, 9);
  assert.equal(candidate.immediate, true);
});

test("dos comandos incompatibles se resuelven con STOP", () => {
  const candidate = getGestureCandidate([hand("left", { thumb: "up" }), hand("right", { thumb: "up" })]);
  assert.equal(candidate.kind, "stop");
  assert.equal(candidate.commandId, 9);
});

test("la pérdida de una mano no inventa una diagonal", () => {
  assert.notEqual(getGestureCandidate([hand("left", { thumb: "up" })]).commandId, 13);
  assert.notEqual(getGestureCandidate([hand("left", { thumb: "up" })]).commandId, 14);
});
