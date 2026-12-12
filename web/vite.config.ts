/// <reference types="vitest/config" />
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// The React UI reaches the API through this server only (plan, decision 1; research R-01): every request under /api/ is
// forwarded to the API with the prefix removed, the browser's own Host kept (changeOrigin stays false), so the browser
// talks to one origin. `vite preview` uses the same proxy. The key is a pattern ("^/api/"): a plain "/api" would also
// forward a path such as /apihealth.
const api = {
  target: process.env.CARGOLINT_API_URL ?? "http://127.0.0.1:8000",
  rewrite: (path: string) => path.replace(/^\/api/, ""),
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy: { "^/api/": api } },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy: { "^/api/": api } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
})
