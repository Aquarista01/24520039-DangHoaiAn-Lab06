import { imageHeader } from "../../packages/image-header";
import sharp from "sharp";
import { mediaSchema, type Media } from "../../packages/contracts";

export class InvalidImage extends Error {
  constructor() {
    super("Invalid or damaged image");
  }
}

function signature(bytes: Buffer) {
  const type = imageHeader(bytes);
  if (
    type === "image/jpeg" &&
    bytes.subarray(-2).equals(Buffer.from([255, 217]))
  )
    return type;
  if (
    type === "image/png" &&
    bytes.subarray(-12).equals(Buffer.from("0000000049454e44ae426082", "hex"))
  )
    return type;
  if (type === "image/webp" && bytes.readUInt32LE(4) === bytes.length - 8)
    return type;
}
export async function validateImage(bytes: Buffer, meta: Media) {
  if (
    !mediaSchema.safeParse(meta).success ||
    bytes.length !== meta.size ||
    signature(bytes) !== meta.mimeType
  )
    throw new InvalidImage();
  try {
    // Decode all frames. A matching header alone cannot establish integrity.
    const image = sharp(bytes, {
      failOn: "warning",
      limitInputPixels: 40_000_000,
      animated: true,
    });
    const info = await image.metadata();
    if ("image/" + info.format !== meta.mimeType) throw new InvalidImage();
    await image.stats();
  } catch {
    throw new InvalidImage();
  }
}
