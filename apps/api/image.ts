import sharp from "sharp";
import { mediaSchema, type Media } from "../../packages/contracts";

export class InvalidImage extends Error {
  constructor() {
    super("Invalid or damaged image");
  }
}

const pngHeader = Buffer.from("89504e470d0a1a0a", "hex");
const pngEnd = Buffer.from("0000000049454e44ae426082", "hex");
function signature(bytes: Buffer) {
  if (
    bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) &&
    bytes.subarray(-2).equals(Buffer.from([255, 217]))
  )
    return "image/jpeg";
  if (
    bytes.subarray(0, 8).equals(pngHeader) &&
    bytes.subarray(-12).equals(pngEnd)
  )
    return "image/png";
  if (
    bytes.length >= 20 &&
    bytes.toString("latin1", 0, 4) === "RIFF" &&
    bytes.readUInt32LE(4) === bytes.length - 8 &&
    bytes.toString("latin1", 8, 12) === "WEBP" &&
    ["VP8 ", "VP8L", "VP8X"].includes(bytes.toString("latin1", 12, 16))
  )
    return "image/webp";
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
