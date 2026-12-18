import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import mongoose from "mongoose";
import { S3Client } from "@aws-sdk/client-s3";
import Pusher from "pusher";
import { databaseUri } from "./database";
import { z } from "zod/v4";
import { s3Storage, type Storage } from "./storage";
import type { Services } from "./app";

const field = { type: String, required: true };
const schema = new mongoose.Schema(
  {
    authorUid: { ...field, index: true },
    username: field,
    caption: field,
    mediaUrl: field,
    verified: { type: Boolean, default: false },
  },
  { timestamps: true },
);
schema.index({ createdAt: -1, _id: -1 });
const Post = mongoose.model("Post", schema);

export async function cloudServices(): Promise<Services> {
  const required = z.string().min(1);
  const env = z
    .object({
      MONGODB_URI: databaseUri,
      VITE_FIREBASE_PROJECT_ID: required,
      AWS_REGION: required,
      S3_BUCKET: required,
      CDN_BASE_URL: z
        .url({ protocol: /^https$/ })
        .transform((v) => v.replace(/\/$/, "")),
      PUSHER_APP_ID: required,
      PUSHER_SECRET: required,
      VITE_PUSHER_CLUSTER: required,
      VITE_PUSHER_KEY: required,
    })
    .parse(process.env);
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST)
    throw Error("Use the isolated services test for emulated tokens");
  const auth = getAuth(
    initializeApp({
      credential: applicationDefault(),
      projectId: env.VITE_FIREBASE_PROJECT_ID,
    }),
  );
  const storage = s3Storage(
    new S3Client({
      region: env.AWS_REGION,
      requestChecksumCalculation: "WHEN_REQUIRED",
    }),
    env.S3_BUCKET,
    env.CDN_BASE_URL,
  );
  const pusher = new Pusher({
    appId: env.PUSHER_APP_ID,
    secret: env.PUSHER_SECRET,
    key: env.VITE_PUSHER_KEY,
    cluster: env.VITE_PUSHER_CLUSTER,
    useTLS: true,
  });
  await mongoose.connect(env.MONGODB_URI);
  return serviceAdapters(auth, storage, pusher);
}
export function serviceAdapters(
  auth: ReturnType<typeof getAuth>,
  storage: Storage,
  pusher: Pusher,
): Services {
  return {
    storage,
    verify: async (token) => {
      try {
        const decoded = await auth.verifyIdToken(token);
        return {
          uid: decoded.uid,
          username: decoded.name || decoded.email?.split("@")[0] || "Member",
        };
      } catch {
        return undefined;
      }
    },
    list: async () =>
      JSON.parse(
        JSON.stringify(
          await Post.find().sort({ createdAt: -1, _id: -1 }).limit(20).lean(),
        ),
      ),
    save: async ({ uid, username, caption, mediaUrl }) => {
      const doc = await Post.create({
        authorUid: uid,
        username,
        caption,
        mediaUrl,
      });
      return {
        ...doc.toObject(),
        _id: doc.id,
        createdAt: doc.createdAt.toISOString(),
      };
    },
    publish: async (post) => {
      await pusher.trigger("posts", "inserted", post);
    },
  };
}
