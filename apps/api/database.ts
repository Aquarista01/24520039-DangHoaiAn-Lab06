import { z } from "zod/v4";

// Mongoose 8 uses the 6.x driver. Keep SRV resolution and OIDC disabled.
export const databaseUri = z
  .string()
  .startsWith("mongodb://")
  .refine((uri) => {
    if (!uri.includes("?")) return true;
    const query = new URLSearchParams(uri.slice(uri.indexOf("?") + 1));
    for (const [key, value] of query) {
      if (
        key.toLowerCase() === "authmechanism" &&
        !/^SCRAM-SHA-(1|256)$/i.test(value)
      )
        return false;
      if (key.toLowerCase() === "authmechanismproperties") return false;
    }
    return true;
  }, "Use a standard MongoDB host list and SCRAM authentication");
