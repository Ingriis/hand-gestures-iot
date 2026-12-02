# Matriz de pruebas y evidencias · Práctica 5.1

Fecha de registro: 30 de noviembre de 2026 (hora local). Proyecto: [hand-gestures-iot](https://github.com/Ingriis/hand-gestures-iot). Vehículo de referencia: `1`.

**Seguridad de la prueba:** las pruebas con el endpoint real solo deben realizarse con el vehículo físico desconectado. No se prueba ni se afirma ejecución física.

## Pruebas automatizadas

Comando: `npm test` · Node.js 24.13.1.

| Caso | Resultado esperado | Resultado observado | Estado | Evidencia |
| --- | --- | --- | --- | --- |
| Pulgar izquierdo arriba/abajo | IDs 1 y 2 | Candidatos 1 y 2 | Aprobado | `npm test`, suite `gesture-engine.test.js` |
| Cuatro combinaciones diagonales | IDs 13–16 usando ambas manos | Los cuatro IDs esperados | Aprobado | `npm test`, suite `gesture-engine.test.js` |
| Horquillas solo con derecha | Índice = 5; índice + medio = 6 | IDs 5 y 6 | Aprobado | `npm test`, suite `gesture-engine.test.js` |
| Luces con pulgar derecho arriba | ID 8 | ID 8 | Aprobado | `npm test`, suite `gesture-engine.test.js` |
| Palma abierta | STOP 9 inmediato | Candidato STOP, `immediate=true` | Aprobado | `npm test`, suite `gesture-engine.test.js` |
| Conflicto de manos | STOP 9 | Candidato STOP 9 | Aprobado | `npm test`, suite `gesture-engine.test.js` |
| Una mano ausente | No generar diagonal | Sin ID diagonal | Aprobado | `npm test`, suite `gesture-engine.test.js` |
| Antirrebote / duplicados | Enviar después de 500 ms y no repetir ID activo | Un POST simulado | Aprobado | `npm test`, suite `command-controller.test.js` |
| Pérdida de seguimiento | STOP 9 tras 200 ms y desarme | Secuencia simulada `[1, 9]`, desarmado | Aprobado | `npm test`, suite `command-controller.test.js` |
| Gesto neutral tras un movimiento | STOP tras 200 ms y conservar armado para siguiente gesto | Secuencia `[1, 9, 2]`, armado | Aprobado | `npm test`, suite `command-controller.test.js` |
| Cambio directo de comando | STOP antes del nuevo movimiento, sin rearme | Secuencia `[1, 9, 2]`, armado | Aprobado | `npm test`, suite `command-controller.test.js` |
| Gesto ambiguo | STOP tras 200 ms y desarme | Secuencia `[1, 9]`, desarmado | Aprobado | `npm test`, suite `command-controller.test.js` |
| Botón DETENER manual | POST prioritario ID 9 y desarme | Una solicitud ID 9 | Aprobado | `npm test`, suite `command-controller.test.js` |
| Desconexión WSS | Intentar STOP y desarmar | Secuencia simulada `[1, 9]`, desarmado | Aprobado | `npm test`, suite `command-controller.test.js` |
| Error HTTP simulado | Entrar en ERROR y no reintentar | Un POST, estado ERROR | Aprobado | `npm test`, suite `command-controller.test.js` |
| REST endpoint y carga | POST al único endpoint con `command_id` | URL, método y cuerpo exactos | Aprobado | `npm test`, suite `api-client.test.js` |
| REST HTTP no exitoso/JSON inválido | Error claro sin aceptar respuesta | 403 y JSON inválido rechazados | Aprobado | `npm test`, suite `api-client.test.js` |
| Catálogo REST | Permitir IDs habilitados y rechazar ID fuera de catálogo | ID 2 enviado; ID 3 rechazado antes de fetch | Aprobado | `npm test`, suite `api-client.test.js` |
| WSS por vehículo/tipo | Aceptar solo vehículo 1 y eventos soportados | Solo `initial_state`/`movement` del vehículo 1 | Aprobado | `npm test`, suite `ws-client.test.js` |
| WSS JSON inválido | Ignorar y reportar error | No entrega evento | Aprobado | `npm test`, suite `ws-client.test.js` |

Resultado acumulado: **20 aprobadas, 0 fallidas** (`npm test`, Node.js 24.13.1, 02/12/2026). Estas pruebas usan datos sintéticos y transporte simulado; las respuestas reales se registran por separado abajo.

## Pruebas pendientes en navegador

| Caso | Resultado esperado | Resultado observado | Estado | Evidencia que falta |
| --- | --- | --- | --- | --- |
| Dos manos y 21 landmarks cada una | 2/2 manos, ambas etiquetadas correctamente | Sin repetir aún tras último cambio | Pendiente | Captura de cámara activa |
| Gestos básicos y mecanismos | Lista resalta el gesto correcto | Pendiente de cámara real | Pendiente | Captura por movimiento |
| Calibración y giro/inversión | Ambas manos calibradas con lateralidad correcta | Pendiente | Pendiente | Captura del progreso y resultado |
| Escritorio y móvil sin scroll | Controles y movimientos visibles dentro del viewport | Pendiente de inspección visual | Pendiente | Capturas de ambas vistas |
| Permiso/error de cámara y teclado | Mensajes claros, foco visible, parada accesible | Pendiente | Pendiente | Capturas o grabación |

## Pruebas REST/WSS reales

La comprobación anterior se ejecutó con la unidad física desconectada. El `initial_state` WSS del vehículo `1` reportó `conectado=0`. Los POST aceptados obtuvieron HTTP 201 y evento WSS `movement` de origen `MANUAL`. En diagonales, el evento publica `codigo = command_id + 1`; se conservan ambos valores para que no se confundan. La prueba de `command_id: 2` fue anterior a la activación reportada por la usuaria; esa fila queda pendiente de repetición.

| Gesto / POST `command_id` | HTTP | Evento WSS (`id_comando`, `codigo`, nombre) | Hora UTC | Estado |
| --- | ---: | --- | --- | --- |
| Avanzar · 1 | 201 | (1, 1, `AVANZAR`) | 2026-12-01 05:29:31.357966 | Aprobado |
| Retroceder recto · 2 | Prueba previa: 409 · `El comando está inactivo` | Prueba previa: sin evento | Pendiente | Usuaria confirma activación; repetir POST/WSS |
| Avanzar + izquierda · 13 | 201 | (13, 14, `AVANZAR_IZQUIERDA`) | 2026-12-01 05:29:32.062148 | Aprobado |
| Avanzar + derecha · 14 | 201 | (14, 15, `AVANZAR_DERECHA`) | 2026-12-01 05:29:32.202290 | Aprobado |
| Retroceder + izquierda · 15 | 201 | (15, 16, `RETROCEDER_IZQUIERDA`) | 2026-12-01 05:29:32.342960 | Aprobado |
| Retroceder + derecha · 16 | 201 | (16, 17, `RETROCEDER_DERECHA`) | 2026-12-01 05:29:32.440987 | Aprobado |
| Subir horquillas · 5 | 201 | (5, 5, `SUBIR_HORQUILLAS`) | 2026-12-01 05:29:32.571920 | Aprobado |
| Bajar horquillas · 6 | 201 | (6, 6, `BAJAR_HORQUILLAS`) | 2026-12-01 05:29:32.741002 | Aprobado |
| Luces · 8 | 201 | (8, 8, `LUCES`) | 2026-12-01 05:29:32.891922 | Aprobado |
| DETENER · 9 | 201 | (9, 9, `DETENER`) | 2026-12-01 05:29:33.059011 | Aprobado |

Prueba adicional de STOP aislado: HTTP 201 y WSS `(id_comando=9, codigo=9, DETENER)`, `origin=MANUAL`. El estado WSS posterior quedó en ID 9 `DETENER`, `conectado=0`. La matriz valida aceptación y publicación del backend, no desplazamiento físico. La prueba previa de #2 refleja el estado antiguo; la aplicación ya permite enviarlo nuevamente.

El evento WSS confirma que el backend publicó un movimiento; no confirma ejecución física.

## Publicación y entrega

| Elemento | Estado | Evidencia / acción |
| --- | --- | --- |
| Repositorio GitHub | Publicado | https://github.com/Ingriis/hand-gestures-iot |
| GitHub Pages | Publicado, HTTP 200 verificado antes de estos cambios | https://ingriis.github.io/hand-gestures-iot/; volver a comprobar tras publicar la revisión actual |
| Vercel | Fuera del despliegue elegido | El README y la conversación usan GitHub Pages; no hay despliegue Vercel registrado |
| CORS del origen publicado | Por confirmar | Revisar con el backend si el origen de GitHub Pages está autorizado |
| Informe PDF para la asignación | Generado localmente, fuera del repositorio | Completar las evidencias de cámara/móvil y cargarlo en la plataforma de la asignación |
