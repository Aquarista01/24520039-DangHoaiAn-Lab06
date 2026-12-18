import { createApi, localServices } from "./app";
import { localBucket } from "./bucket";
async function start() {
  const mode = process.env.VITE_MODE || "local";
  if (mode === "cloud") return (await import("./cloud")).cloudServices();
  if (mode !== "local" || process.env.NODE_ENV === "production")
    throw Error("Cloud configuration required");
  const bucket = localBucket("http://127.0.0.1:4200", "http://127.0.0.1:5173");
  bucket.app.listen(4200, "127.0.0.1");
  return localServices(bucket.storage);
}
start()
  .then((services) => createApi(services).listen(4100, "127.0.0.1"))
  .catch(() => {
    console.error("Check service configuration and connectivity.");
    process.exitCode = 1;
  });
