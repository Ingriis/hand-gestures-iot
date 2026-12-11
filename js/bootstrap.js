const status = document.querySelector("#cameraStatus");
const modelStatus = document.querySelector("#modelStatus");

try {
  await import("./app.js?v=stop-sin-rearme");
} catch (error) {
  console.error("No se pudo iniciar la aplicación de cámara:", error);
  if (status) status.textContent = `No se pudo cargar JavaScript: ${error.message}`;
  if (modelStatus) modelStatus.textContent = "Error al cargar los módulos";
}
