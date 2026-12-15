# TreeHouse OS · demo

Prototipo de sistema operativo para restaurante hecho para TreeHouse Cumbayá. Todos los datos son de demostración.

- **Salón y cuentas:** plano isométrico de mesas con comensales y grupos en espera en la entrada, cuentas y órdenes.
- **Insights y backoffice:** demanda prevista frente a personal, mermas por cámara y P&L.
- **Demo:** recorrido guiado en tres pasos. (1) Un cliente llega desde un anuncio y escribe por un chat con formato de Instagram y el asistente cruza las reservas del sistema con la cámara cenital de las mesas antes de ofrecer una. Se pueden hacer varias reservas seguidas ("Ahora escribe otro cliente"): si dos clientes piden mesa frente al escenario, el primero la consigue y al segundo se le explica que adelante ya está reservado y se le ofrece la mesa de la izquierda, que sigue libre y todavía ve a los artistas. El teléfono tiene tres pestañas: WhatsApp (el cliente llega desde un anuncio y reserva), Instagram (otra clienta cancela y el asistente avisa al primero) y Llamada (`public/demo/llamada.mp3`: dos voces sintéticas generadas con ElevenLabs, cliente y asistente, reservan una mesa mientras los agentes trabajan al ritmo del audio; es una grabación, el agente de voz en vivo con AssemblyAI está en la pestaña Agente). (2) Una cámara apunta al estante de licores: cuenta botellas, descuenta cada batch de cocteles y avisa cuando falta producto; al preparar un batch para un evento de 20 personas, otra cámara muestra al personal sirviendo y cuenta (de forma simulada) cuánto licor entra al recipiente. En el paso 1, después de reservar, se puede simular que una mesa de la terraza cancela: los agentes la liberan y el asistente le escribe al cliente para ofrecerle el cambio. (3) La cuenta se cobra y un agente llena la factura dentro de Contífico (el sistema de facturación que el local ya usa) y la envía al SRI; una tabla compara el proceso de hoy con el propuesto. En cada paso, el panel "Agentes por detrás" (`src/AgentDesk.jsx`) muestra a los agentes de IA tomando control de una computadora: abren el sistema de reservas o el ERP, escriben los datos y hacen clic, con una bitácora de lo que hace cada uno; es una animación guiada por un guion, no controla ninguna computadora. El chat lo responde un modelo de IA cuando el servidor tiene la ruta `/api/chat` (`infra/lambda/chat.mjs`: usa OpenAI si existe el parámetro `/treehouse/demo/openai-api-key` en SSM, y si no, el LLM Gateway de AssemblyAI con la key del agente de voz; con los modelos pequeños del gateway la web prefiere el guion); si el servidor no la tiene o falla, el chat responde con reglas fijas, y las detecciones y el envío al SRI son simulados.
- **Menú:** qué eligen y qué valoran los comensales, qué hacer con cada plato, propuestas semanales de menú del chef y platos nuevos para probar.
- **Cámaras:** aforo por zona, desperdicio y pronóstico de preparación, sobre fotos reales de referencia con detección simulada.
- **Llamada real en la Demo:** en la pestaña Llamada del paso 1 la persona habla por el micrófono y el agente de voz de AssemblyAI reserva con las mismas mesas, cámara y lista de reservas de la demo (configuración en `buildDemoSession`, `src/voice/agentConfig.js`). Si el servidor de voz no está conectado, queda la llamada grabada. Las notificaciones de los chats suenan con una campanita generada en el navegador.
- **Voz del agente:** el agente de voz de AssemblyAI escucha y decide; lo que dice se pronuncia con una voz latinoamericana del catálogo de Streaming TTS de AssemblyAI (`TTS_VOICE` en `src/voice/agentConfig.js`, misma key y mismo token). Si esa conexión falla, habla la voz propia del agente.
- **Agente de voz:** llamada en vivo con el micrófono usando la [Voice Agent API de AssemblyAI](https://www.assemblyai.com/docs/voice-agents/voice-agent-api), más una llamada de ejemplo grabada.

## Puesta en marcha

Requiere Node 20 o superior.

```bash
npm install
cp .env.example .env      # pega tu ASSEMBLYAI_API_KEY en .env
npm run dev               # web en http://localhost:5173 · API en http://localhost:8787
```

Abre la vista **Agente**, pulsa **Iniciar llamada** y permite el micrófono. Usa audífonos para que el agente no se escuche a sí mismo.

Para un despliegue simple: `npm run build && npm start` sirve la web y la API desde el mismo puerto.

## GitHub Pages

Cada push a `main` publica la web en https://crpozo.github.io/demo-restaurant/ (`.github/workflows/pages.yml`).

Pages solo sirve archivos estáticos, así que ahí no corre el servidor de tokens y la key no puede ir en el navegador. Para la llamada en vivo desde Pages, despliega `server/index.js` en un servicio con Node (Lambda, Render, Railway, etc.) con `ASSEMBLYAI_API_KEY` como variable de entorno, y guarda su URL en el repositorio como variable de Actions `VITE_API_BASE` (Settings > Secrets and variables > Actions > Variables). Sin esa variable, Pages muestra la llamada de ejemplo.

## Cómo funciona la voz

1. El navegador pide un token temporal a `GET /api/voice-token`. La API key vive solo en el servidor (`server/index.js`).
2. Con ese token abre un WebSocket a `wss://agents.assemblyai.com/v1/ws` y envía `session.update` con el prompt, el saludo, la voz y las herramientas.
3. El micrófono se envía como PCM16 a 24 kHz (`public/pcm-capture.js`) y el audio del agente se reproduce al llegar (`src/voice/useVoiceAgent.js`).
4. Cuando el agente llama una herramienta, `src/voice/LiveCall.jsx` la resuelve contra los datos de la demo y crea la reserva de mesa, que aparece en **Salón > Reservas > Tomadas por el agente de voz**.

AssemblyAI pone la transcripción, el modelo de lenguaje y la voz en una sola conexión, así que no hace falta otra key.

## Qué ajustar

Todo lo que el agente sabe está en `src/voice/agentConfig.js`: prompt, saludo, voz (`lola`), zonas, mesas y máximo de personas por reserva. El agente reserva mesas: pide personas, día, hora y nombre, verifica la disponibilidad, crea la reserva y se despide.

La disponibilidad y la asignación de mesas son supuestos de la demo. El envío de la confirmación por WhatsApp está simulado.

`lola` es la única voz con acento español nativo de AssemblyAI y su acento no se puede cambiar; el prompt le da el trato y el vocabulario de Ecuador.

## Diseño e imágenes

El estilo sigue el sitio de TreeHouse: encabezado blanco con la marca y la navegación, verde oscuro `#13241A`, acentos cobre `#9C5F43`, títulos en Marcellus y texto en Montserrat.

Las fotos de `public/cameras/` son de referencia y vienen de Pexels (licencia Pexels, uso libre). No son del local de TreeHouse; se pueden reemplazar por capturas propias con el mismo nombre de archivo. Si cambian, hay que ajustar los marcos de detección en `src/CamerasView.jsx` (`ROOM_CAMS` y `KITCHEN_CAM`).

- `terraza.jpg`: Rachel Claire, https://www.pexels.com/photo/people-sitting-on-chairs-at-a-restaurant-5865152/
- `salon.jpg`: Adrien Olichon, https://www.pexels.com/photo/people-in-a-bar-2387675/
- `barra.jpg`: Pavel Danilyuk, https://www.pexels.com/photo/bartender-talking-to-customers-with-glass-of-beer-in-hand-5858034/
- `cocina.jpg`: Aqil Faisal, https://www.pexels.com/photo/people-cooking-in-industrial-kitchen-13971183/


Los videos de `public/demo/` también son de referencia y vienen de Pexels: `mesas.mp4` (video 34344023) y `barra.mp4` (video 10374967, de RDNE Stock project) y `batch.mp4` (video 7219305, un bartender midiendo licor con jigger en un vaso mezclador). Si se reemplazan por tomas propias, hay que ajustar los marcos en `src/DemoView.jsx` (`TABLES`, `PRODUCTS` y el valor `drift` de cada cámara).