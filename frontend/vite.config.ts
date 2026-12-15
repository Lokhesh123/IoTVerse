import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwind()],
  server: {
    port: 5173,
    proxy: {
      "/api/school": "http://127.0.0.1:5011",
      "/api": "http://127.0.0.1:18081",
      "/mqtt": { target: "ws://127.0.0.1:5013", ws: true },
    },
  },
});
