import test from "node:test";
import assert from "node:assert/strict";
import { ApiClient } from "../js/api-client.js";

function withFetch(fakeFetch, callback) {
  const original = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  return Promise.resolve().then(callback).finally(() => { globalThis.fetch = original; });
}

test("REST envía POST y JSON command_id al único endpoint", async () => {
  await withFetch(async (url, options) => {
    assert.equal(url, "https://vehiculo-iot-ingrid.duckdns.org/vehicles/1/movements");
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), { command_id: 13 });
    return new Response(JSON.stringify({ accepted: true }), { status: 200 });
  }, async () => {
    const result = await new ApiClient().sendMovement(13, new AbortController().signal);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { accepted: true });
  });
});

test("REST informa respuestas HTTP no exitosas y JSON inválido", async () => {
  await withFetch(async () => new Response(JSON.stringify({ detail: "denegado" }), { status: 403 }), async () => {
    await assert.rejects(() => new ApiClient().sendMovement(1, new AbortController().signal), /HTTP 403/);
  });
  await withFetch(async () => new Response("no-json", { status: 200 }), async () => {
    await assert.rejects(() => new ApiClient().sendMovement(1, new AbortController().signal), /JSON válido/);
  });
});

test("REST permite RETROCEDER y rechaza códigos ajenos al catálogo antes de fetch", async () => {
  let calls = 0;
  await withFetch(async (_url, options) => {
    calls += 1;
    assert.deepEqual(JSON.parse(options.body), { command_id: 2 });
    return new Response("{}", { status: 200 });
  }, async () => {
    await new ApiClient().sendMovement(2, new AbortController().signal);
    await assert.rejects(() => new ApiClient().sendMovement(3, new AbortController().signal), /catálogo activo/);
    assert.equal(calls, 1);
  });
});
