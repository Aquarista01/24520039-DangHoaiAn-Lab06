// Opt-in integration check. All service addresses are fixed loopback endpoints.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { z } from "zod/v4";
import { once } from "node:events";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signOut,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { initializeApp as admin, deleteApp } from "firebase-admin/app";
import { getAuth as adminAuth } from "firebase-admin/auth";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";
import Pusher from "pusher";
import PusherClient from "pusher-js";
import mongoose from "mongoose";
import { databaseUri } from "../apps/api/database";
import { serviceAdapters } from "../apps/api/cloud";
import { s3Storage } from "../apps/api/storage";
import { createApi } from "../apps/api/app";
import { PostSchema } from "../packages/contracts";

const projectId = "demo-replay-lab06";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:19099";
const auth = getAuth(initializeApp({ projectId, apiKey: randomUUID() }));
connectAuthEmulator(auth, "http://127.0.0.1:19099", { disableWarnings: true });
const app = admin({ projectId });
const verifier = adminAuth(app);
const email = randomUUID() + "@example.org";
const password = randomUUID();
const check = process.argv[2] || "full";
const host = "127.0.0.1";
const Bucket = "replay-lab06";
const origin = "https://cdn.example.org";
const endpoint = "http://127.0.0.1:18333";
const required = z.string().min(1);
const local = z
  .object({
    AWS_ACCESS_KEY_ID: required,
    AWS_SECRET_ACCESS_KEY: required,
    VITE_PUSHER_KEY: required,
    PUSHER_APP_ID: required,
    PUSHER_SECRET: required,
  })
  .parse(parseEnv(await readFile(".local/.env.services", "utf8")));
const s3 = new S3Client({
  endpoint,
  credentials: {
    accessKeyId: local.AWS_ACCESS_KEY_ID,
    secretAccessKey: local.AWS_SECRET_ACCESS_KEY,
  },
  forcePathStyle: true,
  region: "us-east-1",
  requestChecksumCalculation: "WHEN_REQUIRED",
});
const storage = s3Storage(s3, Bucket, origin);
const body = await readFile("apps/web/public/player.jpg");
const file = {
  mimeType: "image/jpeg",
  size: body.length,
  fileName: "player.jpg",
} as const;
async function put(url: string, bytes: Buffer) {
  const response = await fetch(url, {
    method: "PUT",
    body: new Uint8Array(bytes),
    headers: { "Content-Type": file.mimeType, "If-None-Match": "*" },
  });
  assert.equal(response.ok, true, "Direct PUT failed with " + response.status);
}
async function identity() {
  await createUserWithEmailAndPassword(auth, email, password);
  await signOut(auth);
  assert.equal(auth.currentUser, null);
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  const token = await user.getIdToken();
  assert.equal((await verifier.verifyIdToken(token)).uid, user.uid);
  await assert.rejects(verifier.verifyIdToken("invalid"));
  console.log(
    "PASS Firebase Auth Emulator register, logout, login and Admin verification",
  );
  return token;
}
async function images() {
  const { uploadUrl, publicUrl } = await storage.sign("owner", file);
  await put(uploadUrl, body);
  assert.equal(await storage.verifyAndPublish("stranger", publicUrl), false);
  assert.equal(await storage.verifyAndPublish("owner", publicUrl), true);
  const fake = await storage.sign("owner", file);
  await put(fake.uploadUrl, Buffer.alloc(file.size));
  await assert.rejects(storage.verifyAndPublish("owner", fake.publicUrl), {
    name: "Error",
    message: "Invalid or damaged image",
  });
  await assert.rejects(
    s3.send(
      new HeadObjectCommand({
        Bucket,
        Key: fake.publicUrl.slice(origin.length + 1),
      }),
    ),
    { name: "NotFound" },
  );
  console.log(
    "PASS S3-compatible PUT, owner check, conditional GET/copy and fake image rejection",
  );
}
async function pipeline() {
  const token = await identity();
  await images();
  const key = local.VITE_PUSHER_KEY;
  const port = 16001;
  const pusher = new Pusher({
    host,
    port: String(port),
    useTLS: false,
    appId: local.PUSHER_APP_ID,
    key,
    secret: local.PUSHER_SECRET,
  });
  const socket = new PusherClient(key, {
    cluster: "local",
    forceTLS: false,
    wsHost: host,
    wsPort: port,
    enabledTransports: ["ws"],
    disableStats: true,
  });
  const channel = socket.subscribe("posts");
  const event = (name: string) =>
    new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Missing " + name)), 12000);
      channel.bind(name, (payload: unknown) => {
        clearTimeout(timer);
        resolve(payload);
      });
    });
  const server = createApi(serviceAdapters(verifier, storage, pusher)).listen(
    0,
    host,
  );
  try {
    await Promise.all([
      event("pusher:subscription_succeeded"),
      once(server, "listening"),
      mongoose.connect(
        databaseUri.parse(
          "mongodb://127.0.0.1:27027/replay_" +
            randomUUID().replaceAll("-", ""),
        ),
        { serverSelectionTimeoutMS: 7000 },
      ),
    ]);
    const address = server.address();
    assert(address && typeof address !== "string");
    const base = "http://" + host + ":" + address.port + "/api/v2/";
    const post = (route: string, data: unknown, bearer = token) =>
      fetch(base + route, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + bearer,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });
    assert.equal((await post("media/sign", file, "invalid")).status, 401);
    const badGrant = await post("media/sign", file);
    assert.equal(badGrant.status, 200);
    const fake = await badGrant.json();
    await put(fake.uploadUrl, Buffer.alloc(file.size));
    const rejected = await post("posts", {
      caption: "Should never appear",
      mediaUrl: fake.publicUrl,
    });
    assert.equal(rejected.status, 400);
    assert.equal(
      await mongoose.connection.collection("posts").countDocuments(),
      0,
    );
    console.log("PASS forged object returned HTTP 400 with no MongoDB record");
    const grant = await post("media/sign", file);
    assert.equal(grant.status, 200);
    const { uploadUrl, publicUrl } = await grant.json();
    await put(uploadUrl, body);
    const delta = event("inserted");
    const response = await post("posts", {
      caption: "Integration check",
      mediaUrl: publicUrl,
    });
    assert.equal(response.status, 201);
    const saved = PostSchema.parse(await response.json());
    assert.deepEqual(PostSchema.parse(await delta), saved);
    assert.deepEqual(
      PostSchema.array().parse(await (await fetch(base + "posts")).json()),
      [saved],
    );
    const record = await mongoose.connection.collection("posts").findOne({});
    assert(record && record.mediaUrl === publicUrl && !("bytes" in record));
    console.log(
      "PASS Firebase bearer, Express, MongoDB persistence and Pusher SDK websocket delivery",
    );
  } finally {
    server.close();
    channel.unbind_all();
    socket.unsubscribe("posts");
    socket.disconnect();
    await mongoose.disconnect();
  }
}
try {
  if (check === "auth") await identity();
  else if (check === "s3") await images();
  else await pipeline();
} catch (error) {
  console.error(
    "Integration failed",
    error instanceof Error ? error.name : "Unknown",
    error instanceof Error
      ? error.stack?.split("\n").find((line) => line.includes("services.ts:"))
      : "",
  );
  process.exitCode = 1;
} finally {
  await signOut(auth);
  await deleteApp(app);
  s3.destroy();
}
