# Matriz de pruebas y evidencias · Práctica 5.1

Fecha de registro: 30 de noviembre de 2026. Proyecto: [hand-gestures-iot](https://github.com/Ingriis/hand-gestures-iot). Vehículo de referencia: `1`.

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
| Cambio de dirección | STOP antes de permitir otra dirección; rearme | Secuencia `[1, 9]`, desarmado | Aprobado | `npm test`, suite `command-controller.test.js` |
| Gesto ambiguo | STOP tras 200 ms y desarme | Secuencia `[1, 9]`, desarmado | Aprobado | `npm test`, suite `command-controller.test.js` |
| Botón DETENER manual | POST prioritario ID 9 y desarme | Una solicitud ID 9 | Aprobado | `npm test`, suite `command-controller.test.js` |
| Desconexión WSS | Intentar STOP y desarmar | Secuencia simulada `[1, 9]`, desarmado | Aprobado | `npm test`, suite `command-controller.test.js` |
| Error HTTP simulado | Entrar en ERROR y no reintentar | Un POST, estado ERROR | Aprobado | `npm test`, suite `command-controller.test.js` |
| REST endpoint y carga | POST al único endpoint con `command_id` | URL, método y cuerpo exactos | Aprobado | `npm test`, suite `api-client.test.js` |
| REST HTTP no exitoso/JSON inválido | Error claro sin aceptar respuesta | 403 y JSON inválido rechazados | Aprobado | `npm test`, suite `api-client.test.js` |
| Catálogo REST | Rechazar ID no habilitado antes de fetch | ID 3 no enviado | Aprobado | `npm test`, suite `api-client.test.js` |
| WSS por vehículo/tipo | Aceptar solo vehículo 1 y eventos soportados | Solo `initial_state`/`movement` del vehículo 1 | Aprobado | `npm test`, suite `ws-client.test.js` |
| WSS JSON inválido | Ignorar y reportar error | No entrega evento | Aprobado | `npm test`, suite `ws-client.test.js` |

Resultado acumulado: **19 aprobadas, 0 fallidas** (`npm test`, Node.js 24.13.1, 30/11/2026). Son pruebas locales con datos sintéticos y transporte simulado; no constituyen evidencia de reconocimiento con cámara ni de respuestas del backend.

## Pruebas pendientes en navegador

| Caso | Resultado esperado | Resultado observado | Estado | Evidencia que falta |
| --- | --- | --- | --- | --- |
| Dos manos y 21 landmarks cada una | 2/2 manos, ambas etiquetadas correctamente | Sin repetir aún tras último cambio | Pendiente | Captura de cámara activa |
| Gestos básicos y mecanismos | Lista resalta el gesto correcto | Pendiente de cámara real | Pendiente | Captura por movimiento |
| Calibración y giro/inversión | Ambas manos calibradas con lateralidad correcta | Pendiente | Pendiente | Captura del progreso y resultado |
| Escritorio y móvil sin scroll | Controles y movimientos visibles dentro del viewport | Pendiente de inspección visual | Pendiente | Capturas de ambas vistas |
| Permiso/error de cámara y teclado | Mensajes claros, foco visible, parada accesible | Pendiente | Pendiente | Capturas o grabación |

## Pruebas REST/WSS reales

Realizar únicamente con la unidad física desconectada. Antes de armar, confirmar que el WSS entrega `initial_state` para vehículo `1` con `conectado=false`. Por cada gesto, registrar `command_id`, respuesta HTTP y evento WSS externo `movement`; incluir hora, vehículo y origen cuando el backend los envíe.

| Gesto | ID esperado | HTTP observado | Evento WSS observado | Estado | Evidencia |
| --- | ---: | --- | --- | --- | --- |
| Avanzar | 1 | Pendiente | Pendiente | Pendiente | Pendiente |
| Retroceder | 2 | Pendiente | Pendiente | Pendiente | Pendiente |
| Avanzar + izquierda | 13 | Pendiente | Pendiente | Pendiente | Pendiente |
| Avanzar + derecha | 14 | Pendiente | Pendiente | Pendiente | Pendiente |
| Retroceder + izquierda | 15 | Pendiente | Pendiente | Pendiente | Pendiente |
| Retroceder + derecha | 16 | Pendiente | Pendiente | Pendiente | Pendiente |
| Subir horquillas | 5 | Pendiente | Pendiente | Pendiente | Pendiente |
| Bajar horquillas | 6 | Pendiente | Pendiente | Pendiente | Pendiente | 
| Luces | 8 | Pendiente | Pendiente | Pendiente | Pendiente |
| DETENER | 9 | Pendiente | Pendiente | Pendiente | Pendiente |

El evento WSS confirma que el backend publicó un movimiento; no confirma ejecución física.

## Publicación y entrega

| Elemento | Estado | Evidencia / acción |
| --- | --- | --- |
| Repositorio GitHub | Publicado | https://github.com/Ingriis/hand-gestures-iot |
| GitHub Pages | URL visible, versión por verificar | Abrir https://ingriis.github.io/hand-gestures-iot/ y confirmar la última versión de controles con recarga forzada |
| Vercel | Fuera del despliegue elegido | El README y la conversación usan GitHub Pages; no hay despliegue Vercel registrado |
| CORS del origen publicado | Por confirmar | Revisar con el backend si el origen de GitHub Pages está autorizado |
| PDF institucional y conclusiones | Pendiente | Añadir datos institucionales, capturas y resultados observados |
