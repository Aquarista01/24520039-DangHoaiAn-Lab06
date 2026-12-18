// Only inspect the binary prefix here. The server separately decodes the entire object.
export function imageHeader(bytes: Uint8Array) {
  const matches = (offset: number, signature: number[]) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  if (matches(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (matches(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "image/png";
  if (
    bytes.byteLength >= 16 &&
    matches(0, [0x52, 0x49, 0x46, 0x46]) &&
    matches(8, [0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38]) &&
    [0x20, 0x4c, 0x58].includes(bytes[15])
  )
    return "image/webp";
}
