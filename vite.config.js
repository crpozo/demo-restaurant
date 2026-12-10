import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// En desarrollo, /api va al servidor Node que guarda la API key.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": `http://localhost:${process.env.PORT || 8787}` } },
});
