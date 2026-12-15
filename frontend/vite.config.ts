import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwind()],
  server: {
    port: 5173,
    proxy: {
      "/api/school": "http://127.0.0.1:8088",
      "/api": "http://127.0.0.1:18081",
      "/mqtt": { target: "ws://127.0.0.1:9001", ws: true },
    },
  },
});
