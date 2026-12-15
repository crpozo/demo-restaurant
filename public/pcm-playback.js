// AudioWorklet: reproduce el audio del agente (PCM a 24 kHz) desde una cola, fuera del hilo principal.
// El servicio envía bloques de 10 ms en tiempo real; un colchón absorbe los saltos de red y de la página
// para que la voz no se entrecorte. Si la cola se vacía, espera a llenarse otra vez antes de seguir.
class PCMPlayback extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.ratio = (processorOptions.sourceRate / sampleRate) * (processorOptions.speed || 1); // 1 cuando el contexto ya está a 24 kHz
    this.prime = Math.round(processorOptions.sourceRate * processorOptions.buffer);
    this.queue = [];
    this.size = 0; // muestras en cola
    this.off = 0; // posición (fraccionaria) dentro del primer bloque
    this.playing = false;
    this.quiet = 0; // llamadas seguidas sin recibir audio
    this.port.onmessage = (e) => {
      if (e.data === "clear") { this.queue = []; this.size = 0; this.off = 0; this.stop(); return; }
      this.queue.push(e.data); this.size += e.data.length; this.quiet = 0;
    };
  }
  stop() { if (this.playing) { this.playing = false; this.port.postMessage("idle"); } }
  process(_, outputs) {
    const out = outputs[0][0];
    this.quiet++;
    if (!this.playing) {
      // Empieza con el colchón lleno, o con lo que haya si ya no llega más audio (frases muy cortas).
      if (this.size >= this.prime || (this.size > 0 && this.quiet > 40)) { this.playing = true; this.port.postMessage("playing"); }
      else return true;
    }
    for (let i = 0; i < out.length; i++) {
      let cur = this.queue[0];
      while (cur && this.off >= cur.length) { this.off -= cur.length; this.size -= cur.length; this.queue.shift(); cur = this.queue[0]; }
      if (!cur) { this.off = 0; this.size = 0; this.stop(); break; }
      const k = Math.floor(this.off), f = this.off - k;
      const a = cur[k], b = k + 1 < cur.length ? cur[k + 1] : (this.queue[1] ? this.queue[1][0] : a);
      out[i] = a + (b - a) * f;
      this.off += this.ratio;
    }
    return true;
  }
}
registerProcessor("pcm-playback", PCMPlayback);
