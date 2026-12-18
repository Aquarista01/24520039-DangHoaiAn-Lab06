# Live defense practice

Draw the sequence from memory first. A signed-in browser requests a short-lived PUT, sends the image to storage, then posts the CDN URL and caption. Express checks identity and storage ownership. MongoDB holds metadata. Pusher sends the inserted document back to each browser. Use the remaining time to explain a failing test and defend the fix.

## A. Unsafe media upload

Open apps/api/storage.ts, apps/api/image.ts and tests/cloud-storage.test.ts. The grant binds type, length and conditional creation for 120 seconds. The signed URL itself is sensitive. Inspecting object headers cannot establish image content. Show the private staging key, bounded conditional read, signature check and pixel decode, then the conditional copy. An ETag change must prevent the post. The local bucket validates at PUT. There is no avatar proxy here. For the hypothetical Multer exercise, use a patched version meeting the slide minimum of 2.3.0, a MIME allowlist in fileFilter and a 5 MiB limit. fileFilter receives metadata before the bytes are available. Check the signature in a bounded stream or after buffering, before publication. Reject mismatches.

## B. Race between UI and Pusher

Trace apps/web/src/feed.ts. Both the successful response and the event go through the same functional updater. It reads the newest previous state and inserts a valid unseen ID at the front. An older initial GET merges by ID. Show tests/feed.test.ts and the second page in tests/e2e/feed.spec.ts. Explain why effect cleanup must release the channel and socket.

## C. Broken JSON-RPC response

Open packages/mcp-audit-server/index.ts. Register a Zod input and output schema, put machine-readable data in structuredContent and keep the text block for clients. A finding or handled read failure sets isError. Keep diagnostics on stderr. Run npx vitest run tests/mcp.test.ts to show an error followed by a successful call on the same connection.

## D. Ninety-second review

- First 30 seconds. Check response.ok in uploadClient.ts. A rejected HTTP status still resolves fetch.
- Next 30 seconds. Inspect dependencies and cleanup in feed.ts. A closed-over posts array can discard a concurrent insert.
- Last 30 seconds. Find mediaSchema.parse and postInput.parse in apps/api/app.ts. Try an oversized file and an injected author UID in tests/api.test.ts.
