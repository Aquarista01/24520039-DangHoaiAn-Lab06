import { it, expect, vi } from "vitest";
import { Readable } from "node:stream";
import sharp from "sharp";
import {
  CopyObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { s3Storage, newKey } from "../apps/api/storage";
import { InvalidImage } from "../apps/api/image";

const key = newKey("author");
const url = "https://cdn.example.org/" + key;
function setup(
  bytes: Buffer,
  type: string,
  size = bytes.length,
  changed = false,
) {
  const send = vi.fn(
    async (
      command: HeadObjectCommand | GetObjectCommand | CopyObjectCommand,
    ) => {
      if (command instanceof HeadObjectCommand)
        return {
          ContentLength: size,
          ContentType: type,
          ETag: '"revision"',
          VersionId: "one",
        };
      if (command instanceof GetObjectCommand)
        return {
          Body: Readable.from([bytes.subarray(0, 5), bytes.subarray(5)]),
        };
      if (changed) throw Object.assign(Error(), { name: "PreconditionFailed" });
      return {};
    },
  );
  const storage = s3Storage(
    { send } as unknown as S3Client,
    "bucket",
    "https://cdn.example.org",
  );
  return { send, verify: () => storage.verifyAndPublish("author", url) };
}
it.each(["jpeg", "png", "webp"] as const)(
  "decodes a private %s before conditional publication",
  async (format) => {
    const bytes = await sharp({
      create: { width: 10, height: 10, channels: 3, background: "blue" },
    })
      .toFormat(format)
      .toBuffer();
    const { send, verify } = setup(bytes, "image/" + format);
    expect(await verify()).toBe(true);
    expect(send.mock.calls.map(([cmd]) => cmd.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectCommand",
      "CopyObjectCommand",
    ]);
    expect(send.mock.calls[1][0].input).toMatchObject({
      Key: "incoming/" + key,
      IfMatch: '"revision"',
      VersionId: "one",
    });
    expect(send.mock.calls[2][0].input).toMatchObject({
      Key: key,
      CopySource: "bucket/incoming/" + key + "?versionId=one",
      CopySourceIfMatch: '"revision"',
    });
    const changed = setup(bytes, "image/" + format, bytes.length, true);
    expect(await changed.verify()).toBe(false);
  },
);
it("rejects spoofing, truncation and oversized objects before copying", async () => {
  const bytes = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "blue" },
  })
    .png()
    .toBuffer();
  for (const { verify, send } of [
    setup(bytes, "image/jpeg"),
    setup(bytes.subarray(0, 32), "image/png"),
    setup(bytes, "image/png", 5242881),
    setup(bytes, "image/png", 3),
    setup(bytes, "image/png", bytes.length + 1),
    setup(bytes, "image/gif"),
  ]) {
    await expect(verify()).rejects.toThrow(InvalidImage);
    expect(
      send.mock.calls.some(([cmd]) => cmd instanceof CopyObjectCommand),
    ).toBe(false);
  }
});
