import { it, expect, beforeAll, afterAll } from "vitest";
import { once } from "node:events";
import type { Server } from "node:http";
import type { Express } from "express";
import { createApi, localServices } from "../apps/api/app";
import { localBucket } from "../apps/api/bucket";
const servers: Server[] = [];
async function serve(app: Express) {
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  return "http://127.0.0.1:" + address.port;
}
let api: string;
let token: string;
import sharp from "sharp";
const bytes = await sharp({
  create: { width: 3, height: 3, channels: 3, background: "white" },
})
  .png()
  .toBuffer();
const file = { mimeType: "image/png", size: bytes.length };
async function post(route: string, body: unknown, auth = token) {
  return fetch(api + "/api/" + route, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(auth ? { Authorization: "Bearer " + auth } : {}),
    },
    body: JSON.stringify(body),
  });
}
async function register(email: string) {
  return (
    await (
      await post("local/register", { email, password: crypto.randomUUID() }, "")
    ).json()
  ).token;
}
beforeAll(async () => {
  const express = (await import("express")).default;
  const app = express();
  const bucket = localBucket(await serve(app), "http://localhost");
  app.use(bucket.app);
  api = await serve(createApi(localServices(bucket.storage)));
  token = await register("one@example.org");
});
afterAll(() => {
  for (const s of servers) s.close();
});
it.each(["v2/media/sign", "v2/posts"])(
  "guards %s before payload parsing",
  async (route) => {
    for (const key of ["", "invalid"])
      expect((await post(route, {}, key)).status).toBe(401);
  },
);
it("rejects wrong types, oversized files and client-supplied authors", async () => {
  for (const bad of [
    { ...file, mimeType: "text/plain" },
    { ...file, size: 5242881 },
    { ...file, size: 0 },
    { ...file, size: 0.5 },
  ]) {
    expect((await post("v2/media/sign", bad)).status).toBe(400);
  }
  expect((await post("v2/posts", { authorUid: "other" })).status).toBe(400);
});
it("requires a complete, owned, single-use upload and returns the stored post", async () => {
  const { uploadUrl, publicUrl } = await (
    await post("v2/media/sign", file)
  ).json();
  const payload = { caption: "Test frame", mediaUrl: publicUrl };
  expect((await post("v2/posts", payload)).status).toBe(403);
  const put = (type: string) =>
    fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": type, "If-None-Match": "*" },
      body: bytes,
    });
  expect((await put("image/jpeg")).status).toBe(400);
  expect((await put("image/png")).ok).toBe(true);
  expect((await put("image/png")).status).toBe(403);
  expect(
    (await post("v2/posts", payload, await register("two@example.org"))).status,
  ).toBe(403);
  const res = await post("v2/posts", payload);
  expect(res.status).toBe(201);
  expect((await (await fetch(api + "/api/v2/posts")).json())[0]).toMatchObject({
    ...payload,
    username: "one",
    verified: false,
  });
});
it("never serves or publishes a fake image, even at the signed length", async () => {
  const { uploadUrl, publicUrl } = await (
    await post("v2/media/sign", file)
  ).json();
  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/png", "If-None-Match": "*" },
    body: Buffer.alloc(file.size),
  });
  expect(put.status).toBe(400);
  expect((await fetch(publicUrl)).status).toBe(404);
  expect(
    (await post("v2/posts", { caption: "Invalid", mediaUrl: publicUrl }))
      .status,
  ).toBe(403);
});
it("revokes a local bearer on logout without revoking other sessions", async () => {
  const bearer = await register("expire@example.org");
  expect((await post("local/logout", {}, bearer)).status).toBe(204);
  expect((await post("v2/media/sign", file, bearer)).status).toBe(401);
  expect((await post("v2/media/sign", file, token)).status).toBe(200);
});
