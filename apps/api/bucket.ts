import express from "express";
import { validateImage } from "./image";
import { randomUUID } from "node:crypto";
import { newKey, ttl, type Storage } from "./storage";
import type { Media } from "../../packages/contracts";

// Local object storage runs on its own port. Capabilities are single-use.
export function localBucket(origin: string, web: string) {
  const app = express();
  const grants = new Map<
    string,
    Media & { key: string; uid: string; expires: number }
  >();
  const objects = new Map<
    string,
    { uid: string; bytes: Buffer; type: string }
  >();
  const storage: Storage = {
    async sign(uid, file) {
      const key = newKey(uid);
      const token = randomUUID();
      grants.set(token, {
        ...file,
        key,
        uid,
        expires: Date.now() + ttl * 1000,
      });
      setTimeout(() => grants.delete(token), ttl * 1000).unref();
      return {
        uploadUrl: origin + "/put/" + token,
        publicUrl: origin + "/" + key,
      };
    },
    async verifyAndPublish(uid, url) {
      return objects.get(url)?.uid === uid;
    },
  };
  app.use((_req, res, next) => {
    res.set({
      "Access-Control-Allow-Origin": web,
      "Access-Control-Allow-Headers": "Content-Type, If-None-Match",
      "Access-Control-Allow-Methods": "PUT, GET",
      "X-Content-Type-Options": "nosniff",
    });
    next();
  });
  app.options("/put/:token", (_req, res) => {
    res.sendStatus(204);
  });
  app.put(
    "/put/:token",
    express.raw({ type: () => true, limit: "5mb", inflate: false }),
    async (req, res) => {
      const grant = grants.get(req.params.token);
      if (!grant || grant.expires <= Date.now()) {
        res.sendStatus(403);
        return;
      }
      if (
        grant.mimeType !== req.get("content-type") ||
        req.get("if-none-match") !== "*" ||
        grant.size !== req.body?.length
      ) {
        res.sendStatus(400);
        return;
      }
      grants.delete(req.params.token);
      try {
        await validateImage(req.body, {
          mimeType: grant.mimeType,
          size: grant.size,
        });
      } catch {
        res.sendStatus(400);
        return;
      }
      objects.set(origin + "/" + grant.key, {
        uid: grant.uid,
        bytes: req.body,
        type: grant.mimeType,
      });
      res.sendStatus(201);
    },
  );
  app.get("/evidence/:user/:id", (req, res) => {
    const item = objects.get(origin + req.path);
    if (!item) {
      res.sendStatus(404);
      return;
    }
    res.type(item.type).send(item.bytes);
  });
  const errors: express.ErrorRequestHandler = (err, _req, res, _next) => {
    res.sendStatus([400, 413, 415].includes(err.status) ? 400 : 500);
  };
  app.use(errors);
  return { app, storage };
}
