import { z } from "zod/v4";
export const PostSchema = z.object({
  _id: z.string().min(1),
  authorUid: z.string().min(1),
  username: z.string().min(1),
  caption: z.string().trim().min(1).max(600),
  mediaUrl: z.url({ protocol: /^https?$/ }),
  createdAt: z.iso.datetime(),
  verified: z.boolean().default(false),
  alt: z.string().optional(),
});
export type Post = z.infer<typeof PostSchema>;
const extensions = {
  "image/jpeg": /\.jpe?g$/i,
  "image/png": /\.png$/i,
  "image/webp": /\.webp$/i,
};
export const mediaSchema = z
  .strictObject({
    fileName: z.string().min(1).max(255).optional(),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    size: z
      .number()
      .int()
      .positive()
      .max(5 * 1024 * 1024),
  })
  .refine(
    (data) =>
      data.fileName === undefined ||
      extensions[data.mimeType].test(data.fileName),
    "Image extension does not match its type",
  );
export type Media = z.infer<typeof mediaSchema>;
export const postInput = z.strictObject({
  caption: PostSchema.shape.caption,
  mediaUrl: z.url({ protocol: /^https?$/ }),
});
