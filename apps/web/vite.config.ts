import { defineConfig } from "vite";
export default defineConfig({
  envDir: "../..",
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-runtime",
              test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: { strictPort: true, proxy: { "/api": "http://127.0.0.1:4100" } },
});
