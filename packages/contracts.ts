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
export const mediaSchema = z.strictObject({
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  size: z
    .number()
    .int()
    .positive()
    .max(5 * 1024 * 1024),
});
export type Media = z.infer<typeof mediaSchema>;
export const postInput = z.strictObject({
  caption: PostSchema.shape.caption,
  mediaUrl: z.url({ protocol: /^https?$/ }),
});
