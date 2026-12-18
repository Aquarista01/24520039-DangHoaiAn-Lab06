import { createHash, randomUUID } from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mediaSchema, type Media } from "../../packages/contracts";

export const ttl = 120;
export type Storage = {
  sign: (
    uid: string,
    file: Media,
  ) => Promise<{ uploadUrl: string; publicUrl: string }>;
  owns: (uid: string, url: string) => Promise<boolean>;
};
export function prefix(uid: string) {
  return "evidence/" + createHash("sha256").update(uid).digest("hex") + "/";
}
export function newKey(uid: string) {
  return prefix(uid) + randomUUID();
}

export function s3Storage(
  client: S3Client,
  Bucket: string,
  cdn: string,
): Storage {
  return {
    async sign(uid, file) {
      const Key = newKey(uid);
      const command = new PutObjectCommand({
        Bucket,
        Key,
        ContentType: file.mimeType,
        ContentLength: file.size,
        IfNoneMatch: "*",
      });
      const uploadUrl = await getSignedUrl(client, command, {
        expiresIn: ttl,
        signableHeaders: new Set([
          "content-type",
          "content-length",
          "if-none-match",
        ]),
      });
      return { uploadUrl, publicUrl: cdn + "/" + Key };
    },
    async owns(uid, url) {
      const base = cdn + "/" + prefix(uid);
      if (
        !url.startsWith(base) ||
        !/^[a-f0-9-]{36}$/.test(url.slice(base.length))
      )
        return false;
      try {
        const object = await client.send(
          new HeadObjectCommand({ Bucket, Key: url.slice(cdn.length + 1) }),
        );
        return mediaSchema.safeParse({
          mimeType: object.ContentType,
          size: object.ContentLength,
        }).success;
      } catch (error) {
        if (
          error instanceof Error &&
          ["NotFound", "NoSuchKey"].includes(error.name)
        )
          return false;
        throw error;
      }
    },
  };
}
