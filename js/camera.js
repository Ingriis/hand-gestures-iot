export class Camera {
  #stream = null;
  constructor(video) { this.video = video; }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no ofrece acceso a cámara. Usa localhost o HTTPS.");
    this.#stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    this.video.srcObject = this.#stream;
    await new Promise((resolve, reject) => {
      if (this.video.readyState >= HTMLMediaElement.HAVE_METADATA) return resolve();
      this.video.onloadedmetadata = resolve;
      this.video.onerror = () => reject(new Error("No se pudieron leer los metadatos de la cámara."));
    });
    await this.video.play();
    return { width: this.video.videoWidth, height: this.video.videoHeight };
  }

  stop() {
    this.#stream?.getTracks().forEach(track => track.stop());
    this.#stream = null;
    this.video.srcObject = null;
  }

  get active() { return Boolean(this.#stream?.getVideoTracks().some(track => track.readyState === "live")); }
}
