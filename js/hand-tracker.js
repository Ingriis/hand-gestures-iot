import { CONFIG } from "./config.js";

export class HandTracker {
  #landmarker = null;
  async initialize(onStatus = () => {}) {
    onStatus("Cargando MediaPipe…");
    const timeout = (promise, label, ms = 20000) => Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} tardó demasiado. Comprueba tu conexión.`)), ms)),
    ]);
    const { FilesetResolver, HandLandmarker } = await timeout(import("@mediapipe/tasks-vision"), "La librería MediaPipe");
    const vision = await timeout(FilesetResolver.forVisionTasks(CONFIG.mediapipe.wasmRoot), "El runtime WASM de MediaPipe");
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: CONFIG.mediapipe.modelUrl, delegate },
      runningMode: "VIDEO",
      numHands: CONFIG.mediapipe.numHands,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    try {
      this.#landmarker = await timeout(HandLandmarker.createFromOptions(vision, options("GPU")), "El modelo de manos");
    } catch (gpuError) {
      onStatus("GPU no disponible · probando CPU…");
      this.#landmarker = await timeout(HandLandmarker.createFromOptions(vision, options("CPU")), "El modelo de manos");
    }
    onStatus("Modelo listo");
  }
  detect(video, timestamp) {
    if (!this.#landmarker) throw new Error("El modelo de manos no está inicializado.");
    return this.#landmarker.detectForVideo(video, timestamp);
  }
  close() { this.#landmarker?.close(); this.#landmarker = null; }
}
