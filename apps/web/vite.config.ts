import { defineConfig } from "vite";
export default defineConfig({
  envDir: "../..",
  server: { strictPort: true, proxy: { "/api": "http://127.0.0.1:4100" } },
});
