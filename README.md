# Práctica 5.1 · Visión por computadora para IoT

Aplicación estática independiente de CONTROL. MediaPipe procesa el video en el navegador y dibuja hasta dos manos, 21 landmarks por mano. El envío REST inicia desarmado y solo usa el endpoint de movimientos elegido. No conecta un vehículo físico ni transmite imágenes.

La interfaz usa un tema visual futurista de centro de mando, con estados de alto contraste, paneles translúcidos y movimientos resaltados. El diseño mantiene `overflow: hidden` en el viewport para evitar scroll.

## Publicación

- GitHub: [Ingriis/hand-gestures-iot](https://github.com/Ingriis/hand-gestures-iot)
- GitHub Pages: [https://ingriis.github.io/hand-gestures-iot/](https://ingriis.github.io/hand-gestures-iot/).

## Ejecutar localmente

1. Abre esta carpeta como proyecto independiente en VS Code.
2. Ejecuta `python serve.py` desde esta carpeta. Este servidor registra `text/javascript` para los módulos ES; en este Windows, `python -m http.server` servía `.js` como `text/plain` y el navegador no los ejecutaba.
3. Abre `http://localhost:8765` en Chrome o Brave.
4. Pulsa **Iniciar cámara** y permite el acceso. Para comprobar dos manos, mantén ambas abiertas, iluminadas y completas dentro del cuadro.
5. Pulsa **Calibrar postura neutral** y mantén ambas manos en la postura neutra durante aproximadamente un segundo.
6. WSS se conecta automáticamente. Tras iniciar la cámara y calibrar ambas manos, REST se arma automáticamente si WSS reporta `conectado=false`. Si se pierde el seguimiento o la conexión después de armar, habilita el control remoto manualmente al recuperar las condiciones.
7. Pulsa **DETENER + CERRAR** cuando termines. Solicita STOP si el control está armado, desarma y apaga la cámara; con REST desarmado, la parada es solo local. También se apaga al ocultar la pestaña.

La primera carga requiere acceso a jsDelivr para Tasks Vision y al almacenamiento de Google para el modelo y WASM. MediaPipe infiere en el dispositivo. Su librería puede reportar métricas de uso, pero esta aplicación no envía el video ni lo guarda.

## Módulos

```text
index.html
favicon.svg
serve.py
css/styles.css
js/bootstrap.js
js/app.js
js/config.js
js/camera.js
js/hand-tracker.js
js/gesture-engine.js
js/command-controller.js
js/api-client.js
js/ws-client.js
js/ui.js
tests/gesture-engine.test.js
tests/command-controller.test.js
tests/api-client.test.js
tests/ws-client.test.js
scripts/live-contract-check.mjs
scripts/generate-report.py
```

Ejecuta las pruebas de reconocimiento con `npm test` (Node.js 18 o posterior).

Para comprobar el backend real con la unidad **físicamente desconectada**, ejecuta `node scripts/live-contract-check.mjs --confirm-vehicle-disconnected`. El script valida primero el `initial_state` WSS y se detiene sin enviar si no recibe `conectado=false`; después coteja REST con el evento WSS de cada ID habilitado.

Para generar localmente el informe PDF con los resultados documentados, ejecuta `python scripts/generate-report.py` (requiere ReportLab). El archivo se guarda en `output/pdf/`, carpeta ignorada por Git; sube el PDF a la plataforma de la asignación.

MediaPipe Tasks Vision está fijado en **1.2.3**; WASM usa la misma versión y el modelo oficial `hand_landmarker/hand_landmarker/float16/1`. El detector corre en modo `VIDEO`, `numHands: 2`, con inferencia limitada a 24 FPS. El Canvas dibuja las conexiones y los 21 puntos; video y Canvas se reflejan juntos. La orientación de entrada se configura para la cámara observada y la lateralidad de dos manos se asigna por su posición horizontal. El botón **Invertir manos** permite corregir una cámara que entregue la imagen con la orientación contraria; al cambiarlo se borra la calibración.

## Gestos locales y calibración

La calibración recoge 16 muestras por mano en postura neutral y muestra el progreso por separado. La mano izquierda usa pulgar arriba para avanzar y pulgar abajo para retroceder. Las diagonales combinan esa dirección con la mano derecha: índice arriba elige izquierda e índice + medio arriba elige derecha. La lista ilumina el comando candidato y el seguimiento muestra en texto qué dedos detecta. Una barra indica el tiempo de confirmación. Abre por completo cualquier mano para detener. El motor de gestos es una función pura en `gesture-engine.js`.

La interfaz está ajustada al alto visible de la ventana: no permite desplazamiento de página y conserva el botón combinado **DETENER + CERRAR** al alcance. En pantallas estrechas reorganiza los controles y movimientos dentro del mismo viewport.

| Mano / gesto | Interpretación | command_id de vehículo 1 |
| --- | --- | ---: |
| Izquierda, pulgar arriba y otros dedos cerrados | AVANZAR | 1 |
| Izquierda, pulgar abajo y otros dedos cerrados | RETROCEDER | 2 |
| Izquierda pulgar arriba + derecha índice arriba | AVANZAR_IZQUIERDA | 13 |
| Izquierda pulgar arriba + derecha índice y medio arriba | AVANZAR_DERECHA | 14 |
| Izquierda pulgar abajo + derecha índice arriba | RETROCEDER_IZQUIERDA | 15 |
| Izquierda pulgar abajo + derecha índice y medio arriba | RETROCEDER_DERECHA | 16 |
| Derecha, índice extendido | SUBIR_HORQUILLAS | 5 |
| Derecha, índice y medio extendidos | BAJAR_HORQUILLAS | 6 |
| Derecha, pulgar arriba (otros dedos cerrados) | LUCES | 8 |
| Palma abierta en cualquier mano / ambas manos en puño / botón DETENER | DETENER prioritario | 9 |

Los umbrales iniciales ajustables están en `config.js`: dirección del pulgar de 0.28 longitudes de palma y extensión de dedo 1.13. Se confirma un gesto estable por 500 ms; pérdida o ambigüedad se filtra durante 200 ms. La banda alrededor de la postura neutral funciona como zona muerta y el filtro temporal evita activar comandos por un instante. La palma abierta, ambos puños o botón DETENER activan STOP inmediatamente. Una respuesta REST aceptada no equivale a movimiento físico.

## Contratos y estados de seguridad

- Vehículo de referencia: `1`.
- **Único endpoint REST:** `POST https://vehiculo-iot-ingrid.duckdns.org/vehicles/1/movements`.
- Cuerpo: `{"command_id": <id_comando>}`. No se consultan otros endpoints REST. En una prueba anterior `command_id: 2` respondió HTTP 409 cuando estaba inactivo. La usuaria confirma que ya se activó; el gesto y el cliente REST vuelven a permitirlo. Falta repetir la prueba real para registrar la respuesta actualizada.
- Timeout REST: 8 s. No hay reintentos automáticos. Abortar una petición no garantiza que el servidor no la procese.
- WSS de escucha: `wss://vehiculo-iot-ingrid.duckdns.org/ws/vehicles/1`. Solo recibe `initial_state` y `movement`; la aplicación no transmite comandos por WSS.
- El envío requiere cámara activa, calibración de ambas manos, WSS abierto y un `initial_state` con `conectado: false`. La API se valida solo con una respuesta al único endpoint permitido; por ello aparece sin probar antes del primer envío.
- Al volver a postura neutral después de un movimiento, se envía STOP tras 200 ms y el control permanece armado para el siguiente gesto. Al cambiar directamente de comando, se envía STOP antes del siguiente movimiento y también permanece armado.
- La postura neutral, perder el seguimiento o mantener un gesto no fiable durante 200 ms solicita DETENER si hay una maniobra activa o pendiente. Si REST acepta la parada, el control sigue armado y el siguiente gesto válido debe confirmarse de nuevo durante 500 ms.
- El botón de parada, un error REST o la desconexión WSS desarman el control. Una palma abierta o ambos puños solicitan DETENER de inmediato y mantienen el control armado si REST acepta la parada. Si WSS se cae estando armado, se intenta STOP por REST; si no hay red, la detención física queda sin confirmar.
- La barra superior consulta por separado la salud de API y RDS. Los eventos WSS se registran en el registro de actividad.
- Los eventos remotos se insertan con `textContent`; no se guardan credenciales ni se usan otros endpoints.
- WSS se conecta automáticamente al iniciar, reintenta con espera creciente hasta cerrar la página y vuelve a conectar al recuperarse la pestaña.

El control espera la cámara, la calibración y el estado WSS antes del primer armado automático. El pulgar abajo con la mano derecha corresponde a **Sonido** (`command_id: 11`). El mismo gesto con la mano izquierda conserva **Retroceder**.

## Integración futura con CONTROL

Mover `gesture-engine.js` y el arbitraje de `command-controller.js` como módulos reutilizables. Adaptar el cliente al endpoint de movimientos existente en CONTROL sin duplicar contratos. Añadir selector exclusivo de fuente (joystick/CV), exigir rearme al cambiar y no habilitar ambas fuentes a la vez. La integración física requiere un watchdog independiente y queda fuera de esta práctica.

## Estado de validación

Consulta [la matriz de pruebas y evidencias](docs/resultados-pruebas.md). Las 20 pruebas automatizadas verifican el motor de gestos, el cliente REST con respuestas simuladas, el filtrado WSS y el arbitraje seguro. Los contratos reales REST/WSS se probaron con el vehículo físicamente desconectado; faltan las capturas de la cámara real, los landmarks y la vista móvil.
