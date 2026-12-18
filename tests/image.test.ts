import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { validateImage, InvalidImage } from "../apps/api/image";
import { mediaSchema } from "../packages/contracts";

describe.each(["jpeg", "png", "webp"] as const)("%s bytes", (format) => {
  const mimeType = `image/${format}` as const;
  const make = () =>
    sharp({ create: { width: 8, height: 8, channels: 3, background: "green" } })
      .toFormat(format)
      .toBuffer();
  it("requires a readable image of the declared type and size", async () => {
    const bytes = await make();
    const meta = { size: bytes.length, mimeType };
    await expect(validateImage(bytes, meta)).resolves.toBeUndefined();
    await expect(
      validateImage(bytes, {
        ...meta,
        mimeType: format === "png" ? "image/jpeg" : "image/png",
      }),
    ).rejects.toThrow(InvalidImage);
    await expect(
      validateImage(bytes, { ...meta, size: meta.size + 1 }),
    ).rejects.toThrow(InvalidImage);
    const corrupt = Buffer.from(bytes);
    corrupt.fill(0, 16, bytes.length - 12);
    await expect(validateImage(corrupt, meta)).rejects.toThrow(InvalidImage);
    for (const invalid of [
      bytes.subarray(0, 16),
      Buffer.from("Not an image"),
      Buffer.alloc(5242881),
    ]) {
      await expect(
        validateImage(invalid, { size: invalid.length, mimeType }),
      ).rejects.toThrow(InvalidImage);
    }
  });
  it("checks the extension only when a client supplies the original name", () => {
    const meta = { mimeType, size: 5242880 };
    expect(
      mediaSchema.safeParse({
        ...meta,
        fileName: "sample." + format.toUpperCase(),
      }).success,
    ).toBe(true);
    expect(
      mediaSchema.safeParse({ ...meta, fileName: "sample." + format + ".exe" })
        .success,
    ).toBe(false);
    expect(
      mediaSchema.safeParse({
        ...meta,
        fileName: format === "png" ? "file.jpg" : "file.png",
      }).success,
    ).toBe(false);
  });
});
