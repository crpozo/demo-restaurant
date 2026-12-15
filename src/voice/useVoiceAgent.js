import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE, SAMPLE_RATE, TTS_SPEED, TTS_VOICE, TTS_WS_URL, VOICE_WS_URL, buildSession } from "./agentConfig.js";

// Conecta el micrófono del navegador con la Voice Agent API de AssemblyAI.
// Protocolo: session.update → session.ready → input.audio (PCM16 base64) ⇄ reply.audio, transcript.*, tool.call.
// Fluidez: el audio del agente llega en bloques de 10 ms en tiempo real. Se reproduce desde una cola en un AudioWorklet
// (fuera del hilo principal, que en la Demo está ocupado con video y animaciones) y con un colchón contra los saltos.
// Mientras el agente habla, el micrófono envía silencio: así el eco de los parlantes no lo interrumpe ni lo corta.
const JITTER_BUFFER = 0.3; // segundos de audio que se acumulan antes de empezar a sonar
const MIC_TAIL_MS = 350; // el micrófono vuelve un instante después de que el agente termina de hablar

function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function base64ToFloat32(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const pcm = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
  return out;
}

/**
 * @param {{ onToolCall: (name: string, args: object) => object | Promise<object> }} options
 * onToolCall devuelve el resultado de la herramienta; se envía al agente como JSON.
 */
export function useVoiceAgent({ onToolCall, session }) {
  const [status, setStatus] = useState("idle"); // idle | connecting | live | error
  const [error, setError] = useState(null);
  const [messages, setMessages] = useState([]); // { who: "a" | "c" | "s", text }
  const [partial, setPartial] = useState("");
  const [agentSpeaking, setAgentSpeaking] = useState(false);

  const r = useRef({ ws: null, ctx: null, out: null, player: null, stream: null, worklet: null, ready: false, speaking: false, quietAt: 0, pendingResults: [], tts: null, ttsOn: false, ttsDrop: 0, ttsTimer: 0, ttsAlive: 0 });
  const toolRef = useRef(onToolCall);
  toolRef.current = onToolCall;
  const sessionRef = useRef(session); // permite otra configuración del agente (la pestaña Demo usa la suya)
  sessionRef.current = session;

  const push = useCallback((who, text) => setMessages((m) => [...m, { who, text }]), []);

  const stopPlayback = useCallback(() => {
    const s = r.current;
    s.player?.port.postMessage("clear");
    clearTimeout(s.ttsTimer);
    if (s.ttsOn && s.tts?.readyState === WebSocket.OPEN) { s.ttsDrop++; s.tts.send(JSON.stringify({ type: "Cancel" })); } // descarta lo que faltaba por decir
    s.speaking = false; s.quietAt = performance.now();
    setAgentSpeaking(false);
  }, []);

  const cleanup = useCallback(() => {
    const s = r.current;
    s.ready = false;
    if (s.worklet) s.worklet.port.onmessage = null;
    s.stream?.getTracks().forEach((t) => t.stop());
    s.ctx?.close().catch(() => {});
    s.out?.close().catch(() => {});
    if (s.ws && s.ws.readyState <= WebSocket.OPEN) s.ws.close();
    if (s.player) s.player.port.onmessage = null;
    clearTimeout(s.ttsTimer); clearInterval(s.ttsAlive);
    if (s.tts) { const t = s.tts; s.tts = null; try { t.close(); } catch { /* ya cerrado */ } }
    s.ttsOn = false; s.ttsDrop = 0;
    Object.assign(s, { ws: null, ctx: null, out: null, player: null, speaking: false, stream: null, worklet: null, pendingResults: [] });
    setPartial("");
    setAgentSpeaking(false);
  }, []);

  const fail = useCallback((message) => { setError(message); setStatus("error"); cleanup(); }, [cleanup]);

  const play = useCallback((b64) => {
    const s = r.current;
    if (!s.player) return;
    const floats = base64ToFloat32(b64);
    if (!floats.length) return;
    if (!s.speaking) { s.speaking = true; setAgentSpeaking(true); } // desde ya, para silenciar el micrófono antes de que suene
    s.player.port.postMessage(floats, [floats.buffer]);
  }, []);

  // Con la voz del catálogo: el texto que dice el agente se manda a Streaming TTS y se descarta el audio propio del agente.
  const say = useCallback((word) => {
    const s = r.current;
    if (!s.ttsOn || s.tts?.readyState !== WebSocket.OPEN || !word) return;
    s.tts.send(JSON.stringify({ type: "Generate", text: `${word} ` }));
    clearTimeout(s.ttsTimer);
    s.ttsTimer = setTimeout(() => { if (s.tts?.readyState === WebSocket.OPEN) s.tts.send(JSON.stringify({ type: "Flush" })); }, 180);
  }, []);

  const handle = useCallback(async (msg) => {
    const s = r.current;
    switch (msg.type) {
      case "session.ready": s.ready = true; setStatus("live"); break;
      // input.speech.started no corta el audio: un "ajá" o el eco lo dispararían. El servidor decide si es interrupción.
      case "transcript.user.delta": setPartial(msg.text || ""); break; // llega el texto completo hasta el momento
      case "transcript.user": setPartial(""); if (msg.text) push("c", msg.text); break;
      case "reply.audio": if (!s.ttsOn) play(msg.data); break;
      case "transcript.agent.delta": say(msg.delta); break; // llegan las palabras de la respuesta
      case "transcript.agent": if (msg.text) push("a", msg.text); break;
      case "tool.call": {
        let result, isError = false;
        try { result = await toolRef.current(msg.name, msg.arguments || {}); }
        catch (e) { result = { error: e.message }; isError = true; }
        s.pendingResults.push({ type: "tool.result", call_id: msg.call_id, result: JSON.stringify(result), is_error: isError });
        break;
      }
      case "reply.done": {
        if (msg.status === "interrupted") { stopPlayback(); s.pendingResults = []; break; }
        // Los resultados de herramientas se envían al cerrar la respuesta que las pidió.
        const out = s.pendingResults.splice(0);
        out.forEach((m) => s.ws?.readyState === WebSocket.OPEN && s.ws.send(JSON.stringify(m)));
        break;
      }
      case "session.error":
      case "error": fail(`${msg.message || "Error de sesión"}${msg.error_code ? ` (${msg.error_code})` : ""}`); break;
      case "session.ended": setStatus("idle"); cleanup(); break;
      default: break;
    }
  }, [cleanup, fail, play, push, say, stopPlayback]);

  const start = useCallback(async () => {
    if (status === "connecting" || status === "live") return;
    setError(null); setMessages([]); setPartial(""); setStatus("connecting");
    const s = r.current;
    try {
      const tr = await fetch(`${API_BASE}/api/voice-token`);
      const body = await tr.json().catch(() => ({}));
      if (!tr.ok) throw new Error(body.error || `El servidor no entregó el token (${tr.status}).`);

      s.ctx = new AudioContext(); // frecuencia del dispositivo; el worklet baja a 24 kHz
      await s.ctx.resume();
      try { s.out = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: "interactive" }); } catch { s.out = new AudioContext(); }
      await s.out.resume();
      await s.ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}pcm-capture.js`);
      await s.out.audioWorklet.addModule(`${import.meta.env.BASE_URL}pcm-playback.js`);
      s.player = new AudioWorkletNode(s.out, "pcm-playback", { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { sourceRate: SAMPLE_RATE, buffer: JITTER_BUFFER, speed: TTS_VOICE ? TTS_SPEED : 1 } });
      s.player.port.onmessage = (e) => { if (e.data === "idle") { s.speaking = false; s.quietAt = performance.now(); setAgentSpeaking(false); } };
      s.player.connect(s.out.destination);
      try {
        s.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      } catch {
        throw new Error("No hay acceso al micrófono. Permítelo en el navegador y vuelve a intentar.");
      }
      // Con audífonos Bluetooth, usar su micrófono baja todo el sonido a calidad de llamada telefónica.
      // Si el equipo tiene micrófono propio, se usa ese y los audífonos siguen sonando bien.
      try {
        const BT = /bluetooth|airpods|buds|beats|bose|sony|jabra|headset|hands-?free|manos libres/i;
        const label = s.stream.getAudioTracks()[0]?.label || "";
        if (BT.test(label)) {
          const mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications");
          const own = mics.find((d) => /built-?in|macbook|integrado|interno|internal|array/i.test(d.label) && !BT.test(d.label));
          if (own) {
            const better = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: own.deviceId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
            s.stream.getTracks().forEach((t) => t.stop());
            s.stream = better;
          }
        }
      } catch { /* se queda con el micrófono que ya tenía */ }
      const source = s.ctx.createMediaStreamSource(s.stream);
      s.worklet = new AudioWorkletNode(s.ctx, "pcm-capture", { processorOptions: { inputRate: s.ctx.sampleRate, targetRate: SAMPLE_RATE } });
      s.worklet.port.onmessage = (e) => {
        if (!s.ready || s.ws?.readyState !== WebSocket.OPEN) return;
        const bytes = new Uint8Array(e.data);
        if (s.speaking || performance.now() - s.quietAt < MIC_TAIL_MS) bytes.fill(0); // silencio mientras habla el agente
        s.ws.send(JSON.stringify({ type: "input.audio", audio: bytesToBase64(bytes) }));
      };
      source.connect(s.worklet); // solo captura: el micrófono no va a los parlantes

      // Voz del catálogo (opcional): si no conecta, se usa la voz propia del agente.
      if (TTS_VOICE) {
        try {
          const t2 = await fetch(`${API_BASE}/api/voice-token`).then((x) => x.json());
          const tu = new URL(TTS_WS_URL);
          Object.entries({ voice_id: TTS_VOICE, language: "spanish", sample_rate: SAMPLE_RATE, encoding: "pcm_s16le", word_boundaries: "false", token: t2.token }).forEach(([k, v]) => tu.searchParams.set(k, v));
          const tts = new WebSocket(tu);
          s.tts = tts;
          await new Promise((ok, no) => {
            const to = setTimeout(() => no(new Error("timeout")), 4000);
            tts.addEventListener("message", (ev) => {
              let m; try { m = JSON.parse(ev.data); } catch { return; }
              if (m.type === "Begin") { clearTimeout(to); s.ttsOn = true; ok(); }
              else if (m.type === "Audio") { if (!s.ttsDrop) play(m.audio); }
              else if (m.type === "Cancelled") s.ttsDrop = Math.max(0, s.ttsDrop - 1);
            });
            tts.addEventListener("close", () => { clearTimeout(to); if (r.current.tts === tts) r.current.ttsOn = false; no(new Error("closed")); });
            tts.addEventListener("error", () => { clearTimeout(to); no(new Error("error")); });
          });
          s.ttsAlive = setInterval(() => { if (tts.readyState === WebSocket.OPEN) tts.send(JSON.stringify({ type: "KeepAlive" })); }, 50000);
        } catch { s.ttsOn = false; try { s.tts?.close(); } catch { /* noop */ } s.tts = null; }
      }

      const url = new URL(VOICE_WS_URL);
      url.searchParams.set("token", body.token);
      const ws = new WebSocket(url);
      s.ws = ws;
      ws.addEventListener("open", () => ws.send(JSON.stringify({ type: "session.update", session: (sessionRef.current || buildSession)() })));
      ws.addEventListener("message", (ev) => { try { handle(JSON.parse(ev.data)); } catch { /* frame no JSON */ } });
      ws.addEventListener("error", () => fail("No se pudo abrir la conexión con AssemblyAI."));
      ws.addEventListener("close", (ev) => {
        if (r.current.ws !== ws) return;
        if (ev.code !== 1000 && ev.code !== 1005) setError((prev) => prev || `La llamada se cerró (${ev.code}${ev.reason ? `: ${ev.reason}` : ""}).`);
        setStatus((st) => (st === "error" ? st : ev.code === 1000 || ev.code === 1005 ? "idle" : "error"));
        cleanup();
      });
    } catch (e) {
      fail(e.message);
    }
  }, [cleanup, fail, handle, status]);

  const stop = useCallback(() => {
    const s = r.current;
    if (s.ws?.readyState === WebSocket.OPEN) {
      s.ready = false;
      s.ws.send(JSON.stringify({ type: "session.end" })); // el servidor responde session.ended y cierra
      setTimeout(() => { if (r.current.ws === s.ws) { setStatus("idle"); cleanup(); } }, 1500);
    } else { setStatus("idle"); cleanup(); }
  }, [cleanup]);

  // Cierra la sesión al salir de la vista o de la pestaña, para no pagar la ventana de reconexión.
  useEffect(() => {
    const end = () => { const ws = r.current.ws; if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "session.end" })); };
    window.addEventListener("pagehide", end);
    return () => { window.removeEventListener("pagehide", end); end(); cleanup(); };
  }, [cleanup]);

  return { status, error, messages, partial, agentSpeaking, start, stop, note: (text) => push("s", text) };
}
