import { defineConfig } from "vite";
import { samples } from "./src/samples.ts";
import { localIdentity } from "../api/localIdentity.ts";
export default defineConfig({
  envDir: "../..",
  plugins: [
    {
      name: "sprint-preview",
      configureServer(server) {
        const local = localIdentity();
        server.middlewares.use("/api/v2/posts", (_req, res) => {
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(samples("http://127.0.0.1:5173")));
        });
        server.middlewares.use("/api/local/events", (_req, res) => {
          res.writeHead(200, { "Content-Type": "text/event-stream" });
          res.write(": preview\n\n");
        });
        server.middlewares.use("/api/local", async (req, res) => {
          try {
            let text = "";
            for await (const chunk of req) {
              text += chunk;
              if (text.length > 2048) throw Error();
            }
            const result = local.login(
              JSON.parse(text),
              req.url === "/register",
            );
            res.statusCode = result ? 200 : 401;
            res.end(JSON.stringify(result));
          } catch {
            res.writeHead(400);
            res.end();
          }
        });
      },
    },
  ],
});
