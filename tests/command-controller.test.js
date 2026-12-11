import test from "node:test";
import assert from "node:assert/strict";
import { CommandController } from "../js/command-controller.js";

function setup({ fail = false } = {}) {
  const calls = [];
  const api = {
    async sendMovement(commandId) {
      calls.push(commandId);
      if (fail) throw new Error("red caída");
      return { status: 200, body: { ok: true } };
    },
  };
  const controller = new CommandController(api);
  controller.arm({ wsConnected: true, calibrated: true });
  return { controller, calls };
}

const command = commandId => ({ kind: "command", commandId, gesture: `COMANDO ${commandId}` });
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test("envía solo tras 500 ms estable y no duplica el movimiento activo", async () => {
  const { controller, calls } = setup();
  controller.update(command(1), 0);
  controller.update(command(1), 499);
  assert.deepEqual(calls, []);
  controller.update(command(1), 500);
  await flush();
  controller.update(command(1), 900);
  assert.deepEqual(calls, [1]);
  assert.equal(controller.activeCommandId, 1);
});

test("al perder el seguimiento detiene una vez y permite continuar sin rearmar", async () => {
  const { controller, calls } = setup();
  controller.update(command(1), 0);
  controller.update(command(1), 500);
  await flush();
  controller.update({ kind: "lost", reason: "sin manos" }, 600);
  controller.update({ kind: "lost", reason: "sin manos" }, 800);
  await flush();
  controller.update({ kind: "lost", reason: "sin manos" }, 1100);
  assert.deepEqual(calls, [1, 9]);
  assert.equal(controller.armed, true);
  controller.update(command(2), 1200);
  controller.update(command(2), 1699);
  assert.deepEqual(calls, [1, 9]);
  controller.update(command(2), 1700);
  await flush();
  assert.deepEqual(calls, [1, 9, 2]);
});

test("al cambiar de comando detiene primero y conserva el control armado", async () => {
  const { controller, calls } = setup();
  controller.update(command(1), 0);
  controller.update(command(1), 500);
  await flush();
  controller.update(command(2), 600);
  controller.update(command(2), 1100);
  await flush();
  controller.update(command(2), 1101);
  await flush();
  assert.deepEqual(calls, [1, 9, 2]);
  assert.equal(controller.armed, true);
});

test("al volver a neutral envía STOP sin desarmar y permite el siguiente gesto", async () => {
  const { controller, calls } = setup();
  controller.update(command(1), 0);
  controller.update(command(1), 500);
  await flush();
  controller.update({ kind: "neutral" }, 600);
  controller.update({ kind: "neutral" }, 800);
  await flush();
  assert.deepEqual(calls, [1, 9]);
  assert.equal(controller.armed, true);
  assert.equal(controller.state, "ARMADO");

  controller.update(command(2), 900);
  controller.update(command(2), 1400);
  await flush();
  assert.deepEqual(calls, [1, 9, 2]);
  assert.equal(controller.armed, true);
});

test("un gesto ambiguo sostenido activa STOP sin desarmar", async () => {
  const { controller, calls } = setup();
  controller.update(command(1), 0);
  controller.update(command(1), 500);
  await flush();
  const ambiguous = { kind: "ambiguous", reason: "conflicto" };
  controller.update(ambiguous, 600);
  controller.update(ambiguous, 800);
  await flush();
  assert.deepEqual(calls, [1, 9]);
  assert.equal(controller.armed, true);
});

test("el botón de parada manual envía STOP prioritario cuando está armado", async () => {
  const { controller, calls } = setup();
  await controller.emergencyStop();
  assert.deepEqual(calls, [9]);
  assert.equal(controller.armed, false);
});

test("una desconexión WSS intenta STOP y deja el control desarmado", async () => {
  const { controller, calls } = setup();
  controller.update(command(1), 0);
  controller.update(command(1), 500);
  await flush();
  await controller.connectionLost("WSS cerrado");
  assert.deepEqual(calls, [1, 9]);
  assert.equal(controller.armed, false);
});

test("un error HTTP cambia el estado a ERROR y no reenvía", async () => {
  const { controller, calls } = setup({ fail: true });
  controller.update(command(2), 0);
  controller.update(command(2), 500);
  await flush();
  assert.deepEqual(calls, [2]);
  assert.equal(controller.armed, false);
  assert.equal(controller.state, "ERROR");
});
