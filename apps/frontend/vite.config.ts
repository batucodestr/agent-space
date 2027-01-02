import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
const api = `127.0.0.1:${process.env.AGENT_SPACE_PORT ?? 8787}`;
export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1600 }, // the 3D office (three.js) is one lazy chunk
  optimizeDeps: { include: ["@xyflow/react", "@remotion/player", "remotion", "three", "@react-three/fiber", "@react-three/drei", "@react-three/postprocessing", "postprocessing", "three-stdlib"] },
  server: { port: 5173, strictPort: true, host: "127.0.0.1", proxy: { "/api": `http://${api}`, "/studio-media": `http://${api}`, "/ws": { target: `ws://${api}`, ws: true } } },
});
