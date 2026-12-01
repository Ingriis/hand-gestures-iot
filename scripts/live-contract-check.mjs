const baseUrl = "https://vehiculo-iot-ingrid.duckdns.org";
const wsUrl = "wss://vehiculo-iot-ingrid.duckdns.org/ws/vehicles/1";
const movementUrl = `${baseUrl}/vehicles/1/movements`;
const commands = process.argv.includes("--stop-only") ? [9] : [1, 2, 13, 14, 15, 16, 5, 6, 8, 9];
const timeoutMs = 10000;

if (!process.argv.includes("--confirm-vehicle-disconnected")) {
  console.error("Blocked: re-run only with --confirm-vehicle-disconnected while the physical vehicle is disconnected.");
  process.exit(2);
}

const socket = new WebSocket(wsUrl);
const queue = [];
const waiters = [];
let socketError = null;

socket.addEventListener("message", event => {
  let message;
  try { message = JSON.parse(event.data); }
  catch { return; }
  const waiterIndex = waiters.findIndex(waiter => waiter.matches(message));
  if (waiterIndex >= 0) {
    const [waiter] = waiters.splice(waiterIndex, 1);
    clearTimeout(waiter.timer);
    waiter.resolve(message);
  } else queue.push(message);
});
socket.addEventListener("error", () => { socketError = new Error("WSS connection failed"); });

function nextMessage(matches) {
  const queueIndex = queue.findIndex(matches);
  if (queueIndex >= 0) return Promise.resolve(queue.splice(queueIndex, 1)[0]);
  if (socketError) return Promise.reject(socketError);
  return new Promise((resolve, reject) => {
    const waiter = { matches, resolve, reject, timer: 0 };
    waiter.timer = setTimeout(() => {
      const index = waiters.indexOf(waiter);
      if (index >= 0) waiters.splice(index, 1);
      reject(new Error("Timed out waiting for WSS event"));
    }, timeoutMs);
    waiters.push(waiter);
  });
}

const initialState = await nextMessage(message => message.type === "initial_state" && Number(message.state?.id_vehiculo) === 1);
if (!(initialState.state?.conectado === false || initialState.state?.conectado === 0)) {
  console.error(JSON.stringify({ blocked: true, reason: "WSS did not confirm conectado=false", initialState }));
  socket.close();
  process.exit(3);
}

const results = [];
for (const commandId of commands) {
  const requestStartedAt = Date.now();
  const eventPromise = nextMessage(message => {
    const eventTime = Date.parse(message.timestamp ?? message.fecha_actualizacion ?? "");
    return message.type === "movement" && Number(message.id_vehiculo) === 1
      && Number(message.id_comando ?? message.codigo) === commandId
      && Number.isFinite(eventTime) && eventTime >= requestStartedAt - 1000;
  });
  const response = await fetch(movementUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ command_id: commandId }),
  });
  const text = await response.text();
  let responseBody = null;
  if (text) {
    try { responseBody = JSON.parse(text); }
    catch {
      void eventPromise.catch(() => {});
      throw new Error(`command_id ${commandId}: REST response was not valid JSON`);
    }
  }
  if (!response.ok) {
    void eventPromise.catch(() => {});
    results.push({ command_id: commandId, http_status: response.status, response: responseBody, event_type: null, result: "HTTP rechazado" });
    continue;
  }
  const event = await eventPromise;
  results.push({
    command_id: commandId,
    http_status: response.status,
    event_type: event.type,
    id_vehiculo: event.id_vehiculo,
    id_comando: event.id_comando,
    codigo: event.codigo,
    comando: event.comando,
    origin: event.origin,
    timestamp: event.timestamp,
  });
}

socket.close();
console.log(JSON.stringify({ initial_state: initialState.state, verified_movements: results }, null, 2));
