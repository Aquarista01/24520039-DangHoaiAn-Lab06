import { createHash, randomUUID } from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  CopyObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mediaSchema, type Media } from "../../packages/contracts";

import { validateImage, InvalidImage } from "./image";
export const ttl = 120;
export type Storage = {
  sign: (
    uid: string,
    file: Media,
  ) => Promise<{ uploadUrl: string; publicUrl: string }>;
  verifyAndPublish: (uid: string, url: string) => Promise<boolean>;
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
        Key: "incoming/" + Key,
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
    async verifyAndPublish(uid, url) {
      const base = cdn + "/" + prefix(uid);
      if (
        !url.startsWith(base) ||
        !/^[a-f0-9-]{36}$/.test(url.slice(base.length))
      )
        return false;
      try {
        const destination = url.slice(cdn.length + 1);
        const Key = "incoming/" + destination;
        const head = await client.send(new HeadObjectCommand({ Bucket, Key }));
        const meta = mediaSchema.safeParse({
          mimeType: head.ContentType,
          size: head.ContentLength,
        });
        if (!meta.success || !head.ETag || head.ContentEncoding)
          throw new InvalidImage();
        // Keep the source private. Pin both the inspection and the server-side copy to this version.
        const source = { Bucket, Key, VersionId: head.VersionId };
        const result = await client.send(
          new GetObjectCommand({ ...source, IfMatch: head.ETag }),
        );
        if (!result.Body) throw new InvalidImage();
        const bytes = Buffer.alloc(meta.data.size);
        let count = 0;
        for await (const chunk of result.Body as AsyncIterable<Uint8Array>) {
          if (count + chunk.byteLength > bytes.length) throw new InvalidImage();
          bytes.set(chunk, count);
          count += chunk.byteLength;
        }
        if (count !== bytes.length) throw new InvalidImage();
        await validateImage(bytes, meta.data);
        const version = head.VersionId
          ? "?versionId=" + encodeURIComponent(head.VersionId)
          : "";
        await client.send(
          new CopyObjectCommand({
            Bucket,
            Key: destination,
            CopySource: Bucket + "/" + Key + version,
            CopySourceIfMatch: head.ETag,
            ContentType: meta.data.mimeType,
            MetadataDirective: "REPLACE",
          }),
        );
        return true;
      } catch (error) {
        if (
          error instanceof Error &&
          [
            "NotFound",
            "NoSuchKey",
            "PreconditionFailed",
            "NoSuchVersion",
          ].includes(error.name)
        )
          return false;
        throw error;
      }
    },
  };
}
