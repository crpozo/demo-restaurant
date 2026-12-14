import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE, SAMPLE_RATE, VOICE_WS_URL, buildSession } from "./agentConfig.js";

// Conecta el micrófono del navegador con la Voice Agent API de AssemblyAI.
// Protocolo: session.update → session.ready → input.audio (PCM16 base64) ⇄ reply.audio, transcript.*, tool.call.
// Fluidez: el audio del agente se reproduce en un contexto a 24 kHz (sin remuestrear cada bloque, que causa chasquidos)
// y con un colchón corto contra los saltos de red. Solo se corta cuando el servidor confirma una interrupción.
const JITTER_BUFFER = 0.12; // segundos de audio que se acumulan antes de empezar a sonar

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

  const r = useRef({ ws: null, ctx: null, out: null, stream: null, worklet: null, ready: false, nextTime: 0, sources: new Set(), pendingResults: [] });
  const toolRef = useRef(onToolCall);
  toolRef.current = onToolCall;
  const sessionRef = useRef(session); // permite otra configuración del agente (la pestaña Demo usa la suya)
  sessionRef.current = session;

  const push = useCallback((who, text) => setMessages((m) => [...m, { who, text }]), []);

  const stopPlayback = useCallback(() => {
    const s = r.current;
    s.sources.forEach((src) => { try { src.stop(); } catch { /* ya terminó */ } });
    s.sources.clear();
    s.nextTime = 0;
    setAgentSpeaking(false);
  }, []);

  const cleanup = useCallback(() => {
    const s = r.current;
    s.ready = false;
    if (s.worklet) s.worklet.port.onmessage = null;
    s.stream?.getTracks().forEach((t) => t.stop());
    s.sources.forEach((src) => { try { src.stop(); } catch { /* noop */ } });
    s.sources.clear();
    s.ctx?.close().catch(() => {});
    s.out?.close().catch(() => {});
    if (s.ws && s.ws.readyState <= WebSocket.OPEN) s.ws.close();
    Object.assign(s, { ws: null, ctx: null, out: null, nextTime: 0, stream: null, worklet: null, pendingResults: [] });
    setPartial("");
    setAgentSpeaking(false);
  }, []);

  const fail = useCallback((message) => { setError(message); setStatus("error"); cleanup(); }, [cleanup]);

  const play = useCallback((b64) => {
    const s = r.current;
    if (!s.out) return;
    const floats = base64ToFloat32(b64);
    if (!floats.length) return;
    const buf = s.out.createBuffer(1, floats.length, SAMPLE_RATE);
    buf.getChannelData(0).set(floats);
    const src = s.out.createBufferSource();
    src.buffer = buf;
    src.connect(s.out.destination);
    // Si la cola se vació (inicio de respuesta o salto de red), deja un colchón antes de seguir.
    if (s.nextTime < s.out.currentTime + 0.01) s.nextTime = s.out.currentTime + JITTER_BUFFER;
    src.start(s.nextTime);
    s.nextTime += buf.duration;
    s.sources.add(src);
    src.onended = () => { s.sources.delete(src); if (!s.sources.size) setAgentSpeaking(false); };
    setAgentSpeaking(true);
  }, []);

  const handle = useCallback(async (msg) => {
    const s = r.current;
    switch (msg.type) {
      case "session.ready": s.ready = true; setStatus("live"); break;
      // input.speech.started no corta el audio: un "ajá" o el eco lo dispararían. El servidor decide si es interrupción.
      case "transcript.user.delta": setPartial(msg.text || ""); break; // llega el texto completo hasta el momento
      case "transcript.user": setPartial(""); if (msg.text) push("c", msg.text); break;
      case "reply.audio": play(msg.data); break;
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
  }, [cleanup, fail, play, push, stopPlayback]);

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
      try {
        s.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
      } catch {
        throw new Error("No hay acceso al micrófono. Permítelo en el navegador y vuelve a intentar.");
      }
      const source = s.ctx.createMediaStreamSource(s.stream);
      s.worklet = new AudioWorkletNode(s.ctx, "pcm-capture", { processorOptions: { inputRate: s.ctx.sampleRate, targetRate: SAMPLE_RATE } });
      s.worklet.port.onmessage = (e) => {
        if (!s.ready || s.ws?.readyState !== WebSocket.OPEN) return;
        s.ws.send(JSON.stringify({ type: "input.audio", audio: bytesToBase64(new Uint8Array(e.data)) }));
      };
      source.connect(s.worklet); // solo captura: el micrófono no va a los parlantes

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
