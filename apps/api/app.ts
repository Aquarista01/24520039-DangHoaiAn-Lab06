import express, { type ErrorRequestHandler, type Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import type { Identity } from "./localIdentity";
import { localIdentity } from "./localIdentity";
import {
  mediaSchema,
  postInput,
  PostSchema,
  type Post,
} from "../../packages/contracts";
import { InvalidImage } from "./image";
import type { Storage } from "./storage";
import { samples } from "./samples";

export interface Services {
  storage: Storage;
  verify: (token: string) => Promise<Identity | undefined>;
  list: () => Promise<unknown>;
  save: (post: Identity & z.infer<typeof postInput>) => Promise<unknown>;
  publish: (post: Post) => Promise<void>;
  local?: {
    identity: ReturnType<typeof localIdentity>;
    clients: Set<Response>;
  };
}
export function localServices(storage: Storage): Services {
  const clients = new Set<Response>();
  const identity = localIdentity();
  const posts = PostSchema.array().parse(samples("http://127.0.0.1:5173"));
  return {
    storage,
    verify: identity.verify,
    local: { clients, identity },
    list: async () => posts.slice(0, 20),
    save: async ({ uid, username, caption, mediaUrl }) => {
      const post = {
        _id: randomUUID(),
        authorUid: uid,
        username,
        caption,
        mediaUrl,
        createdAt: new Date().toISOString(),
        verified: false,
      };
      posts.unshift(post);
      return post;
    },
    publish: async (post) => {
      for (const client of clients)
        client.write("data: " + JSON.stringify(post) + "\n\n");
    },
  };
}
export function createApi(services: Services) {
  const app = express();
  const local = services.local;
  const json = express.json({ limit: "10kb" });
  if (local) {
    app.post(["/api/local/login", "/api/local/register"], json, (req, res) => {
      const result = local.identity.login(
        req.body,
        req.path.endsWith("register"),
      );
      if (!result) {
        res.sendStatus(401);
        return;
      }
      res.json(result);
    });
    app.post("/api/local/logout", (req, res) => {
      const token = /^Bearer (\S+)$/i.exec(req.get("Authorization") || "")?.[1];
      if (!token || !local.identity.logout(token)) {
        res.sendStatus(401);
        return;
      }
      res.sendStatus(204);
    });
    app.get("/api/local/events", (req, res) => {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      });
      res.write(": ready\n\n");
      local.clients.add(res);
      const ping = setInterval(() => res.write(": ping\n\n"), 15000);
      req.on("close", () => {
        clearInterval(ping);
        local.clients.delete(res);
      });
    });
  }
  app.get("/api/v2/posts", async (_req, res) => {
    res.json(PostSchema.array().parse(await services.list()));
  });
  app.use(
    "/api/v2",
    async (req, res, next) => {
      const token = /^Bearer (\S+)$/i.exec(req.get("Authorization") || "")?.[1];
      const user = token && (await services.verify(token));
      if (!user) {
        res.status(401).json({ error: "Sign in required" });
        return;
      }
      res.locals.user = user;
      next();
    },
    json,
  );
  app.post("/api/v2/media/sign", async (req, res) => {
    const file = mediaSchema.parse(req.body);
    res
      .set("Cache-Control", "no-store")
      .json(await services.storage.sign(res.locals.user.uid, file));
  });
  app.post("/api/v2/posts", async (req, res) => {
    const user: Identity = res.locals.user;
    const data = postInput.parse(req.body);
    if (!(await services.storage.verifyAndPublish(user.uid, data.mediaUrl))) {
      res
        .status(403)
        .json({ error: "Media unavailable or owned by another user" });
      return;
    }
    const post = PostSchema.parse(await services.save({ ...user, ...data }));
    try {
      await services.publish(post);
    } catch {
      console.error("Post saved but broadcast failed");
    }
    res.status(201).json(post);
  });
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    const bad =
      error instanceof InvalidImage ||
      error instanceof z.ZodError ||
      [400, 413, 415].includes(error.status);
    res
      .status(bad ? 400 : 500)
      .json({ error: bad ? "Invalid request" : "Service unavailable" });
  };
  app.use(errors);
  return app;
}
