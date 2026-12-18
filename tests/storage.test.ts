import { it, expect } from "vitest";
import { S3Client } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { s3Storage } from "../apps/api/storage";
it("binds type, length, conditional creation and a 120 second lifetime in an actual AWS signature", async () => {
  const client = new S3Client({
    region: "us-east-1",
    credentials: { accessKeyId: randomUUID(), secretAccessKey: randomUUID() },
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const storage = s3Storage(
    client,
    "lab-test-bucket",
    "https://cdn.example.org",
  );
  const result = await storage.sign("owner", {
    mimeType: "image/png",
    size: 123,
  });
  const params = new URL(result.uploadUrl).searchParams;
  expect(params.get("X-Amz-Expires")).toBe("120");
  expect(params.get("X-Amz-SignedHeaders")?.split(";")).toEqual(
    expect.arrayContaining(["content-type", "content-length", "if-none-match"]),
  );
  expect(await storage.verifyAndPublish("other", result.publicUrl)).toBe(false);
  expect(
    await storage.verifyAndPublish("owner", result.publicUrl + "/../other"),
  ).toBe(false);
});
