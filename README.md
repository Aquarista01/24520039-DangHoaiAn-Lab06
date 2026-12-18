# Replay · Lab 06

**Đặng Hoài An · 24520039 · [Aquarista01](https://github.com/Aquarista01)**
Web Application Development · UIT · Exercises 0.1–3.2 and In-Class Sprints 1–3

Replay is a simulated esports evidence feed for #JusticeForHimassTanVuu. Its example posts, verification badges, stories and AI-generated illustrations make no allegations about real people.

![Desktop feed](docs/evidence/feed-1440.png)

## Run on Windows

Use the complete branch **ex3-ci-career-readiness**. This is the GitHub default. Earlier branches are milestones.

Install Git, Node.js 24 with npm and Chrome. From the local repository root in PowerShell run

```powershell
git switch ex3-ci-career-readiness
npm.cmd ci
code .
npm.cmd run dev
```

Open [Replay](http://127.0.0.1:5173). Use **Sign in → Create account** with a disposable email and a unique practice password of at least eight characters. Add a caption and choose an image from apps/web/public. Watch the new post appear in a second tab. Use Tab, Enter and Escape to open and close stories. Like, Verify and Save persist on this browser. A community vote never awards a moderator badge. Share copies a link to a post in the current feed.

Local mode requires no .env. The API on 4100 stores salted password hashes, sessions and posts in memory. The local storage adapter on 4200 holds binary data. Restarting the server clears both stores. Local tokens expire in one hour. Logout revokes the current local token. Reloading clears the browser's in-memory session. Vite proxies /api and the local event stream. Keep the exact loopback hostname above for CORS. Local mode is for practice only.

## Architecture

| Layer | Implementation |
| --- | --- |
| Browser | React 19, Vite 8, strict TypeScript, native dialogs and FormData in apps/web/src. The feed merges a bounded initial list with validated deltas by ID. |
| API | Express 5 in apps/api/app.ts. GET /api/v2/posts returns the newest 20 posts. Both POST /api/v2/media/sign and POST /api/v2/posts require a bearer token. Errors include 401 for invalid credentials, 400 for invalid input and 403 for an unavailable or foreign object. |
| Storage | apps/api/storage.ts signs a 120-second AWS S3 PUT for JPEG, PNG or WebP, 1 to 5,242,880 bytes. Content-Type, Content-Length and If-None-Match are signed. The browser supplies the length automatically. XHR sends bytes directly with progress and cancellation. The API checks the exact CDN path, UID-derived prefix and actual image before saving. |
| Persistence and events | apps/api/cloud.ts verifies Firebase ID tokens and writes metadata to Mongoose 8 with a descending creation time and ID index. Pusher sends posts/inserted after saving. An unsuccessful broadcast leaves the durable post available on reload. Local events use SSE. |
| QA | packages/mcp-audit-server uses MCP v2 over stdio. agent wraps read-only checks and browser diagnostics, with human review for each edit. |

## Media checks

The browser submits the original filename, MIME type and byte count. The API rejects a mismatched extension (.jpg/.jpeg, .png or .webp). Older clients may omit the name. Storage keys are generated independently of filenames. The preview checks the signature, but only the storage checks authorize publication.

- The local bucket consumes the grant, checks the exact size and MIME and validates the bytes before storing anything.
- S3 accepts a signed direct PUT only to a private incoming/evidence/ key. On POST /api/v2/posts, the API checks ownership, reads the object metadata and downloads at most 5 MiB for inspection. The GET and storage-side copy use the original ETag and version ID when available. Only a validated image is copied to evidence/ with a fresh Content-Type. MongoDB stores its CDN URL and post metadata. Failures stop before persistence and broadcast.
- apps/api/image.ts checks JPEG markers, PNG signature and end chunk or the WebP RIFF header, length and chunk type. Sharp decodes the pixels with a 40 million pixel ceiling and rejects decoder warnings. This catches a forged header or damaged image that a MIME filter could accept. No Multer is needed because the browser uploads to object storage directly. The API receives JSON and inspects the stored object independently.

## Optional service configuration

Copy the example at the root with `Copy-Item .env.example .env` once. Restart both processes after changes. Only VITE_ values may reach the browser. Keep private JSON outside this checkout.

1. Set VITE_MODE to cloud. Enable email/password authentication in Firebase. Set VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN and VITE_FIREBASE_PROJECT_ID from the web app. Point GOOGLE_APPLICATION_CREDENTIALS to an external Admin credential for the same project.
2. Provide MONGODB_URI for a dedicated database using an explicit mongodb:// host list. Use TLS and SCRAM for remote connections. In Atlas choose the standard connection string and include the replica set options. Set PUSHER_APP_ID, PUSHER_SECRET, VITE_PUSHER_KEY and VITE_PUSHER_CLUSTER for one Channels app.
3. Provide AWS_REGION, S3_BUCKET and the HTTPS CDN_BASE_URL mapped to the bucket root. Use the AWS credential chain or AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY. Grant the service PutObject and GetObject under incoming/evidence/ and PutObject under evidence/. Versioned buckets also need GetObjectVersion on the source. Keep incoming/ private and expire staged objects with a lifecycle rule, including noncurrent versions. Allow the CDN to read only evidence/ from a separate origin with nosniff.
4. Configure bucket CORS for the exact web origin, PUT and the Content-Type and If-None-Match headers. Block public bucket access. Test browser preflight and a full upload with the intended CDN before deployment.
5. VITE_SENTRY_DSN independently enables a React error boundary, browser tracing and LCP, INP and CLS reporting. No DSN is required for the local lab. OPENAI_API_KEY and QA_MODEL enable the optional model run. Keep both server-side. Use synthetic data when running model-backed browser checks.

### Dependency security

Mongoose 8 is required for the exercise. The lockfile uses the 6.22.0 MongoDB driver for the [timeout fix](https://github.com/advisories/GHSA-77w5-j825-v4qm). npm audit still flags mongodb and its parent mongoose. The remaining [SRV](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c) and [OIDC](https://github.com/advisories/GHSA-c5cf-gf4q-92vj) fixes require driver 7.x. apps/api/database.ts rejects SRV URIs and non-SCRAM authentication mechanisms before connecting. This limits exposure in Replay. It does not patch the dependency. Reassess the driver before deploying outside the lab.

## Verification

Use local mode for tests. Stop any other copy of the app before running the full suite. Playwright launches the dev processes and uses installed Chrome on Windows. On Linux run `npx playwright install --with-deps chromium` first.

```powershell
npm.cmd run verify
npm.cmd run qa
```

The verification script runs typecheck, lint, Vitest, Playwright and build. Individual commands are npm run typecheck, npm run lint, npm test, npm run e2e and npm run build. The Actions workflow also installs dependencies on every push and pull request. Run the following in a second terminal while npm run dev is running. Build first for Lighthouse.

```powershell
npm.cmd run qa:browser
npm.cmd run build
npm.cmd run lighthouse
```

Lighthouse opens a production preview on 4173 and audits the rendered article at 390 × 844. Its report is in .local/accessibility.html. Set `$env:CAPTURE='1'` to regenerate the E2E or Lighthouse screenshots. The first navigation-mode development audit timed out waiting for page load. The production snapshot completed without warnings. Automated checks do not certify WCAG conformance.

## MCP and the model loop

From the root launch `node --import tsx packages/mcp-audit-server/index.ts` for a raw stdio host. The [v2 SDK](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/servers/tools.md) exposes registerTool with Zod 4 input and output schemas. The slide 26 transport example negotiated 2025-11-25 in the installed SDK. The audit server uses serveStdio(createServer) and the local client pins 2026-07-28 via server/discover. tests/mcp.test.ts checks the negotiated revision. Browser MCP connections retain their own defaults. There is no HTTP MCP listener. The built-in tools check_env_leaks and audit_wcag_buttons take a relative dir such as apps or tests/fixtures/broken.tsx. The latter is an intentional defect. The scanner skips dependencies, generated folders and nested fixture folders during normal scans. Name fixtures explicitly to exercise them. These are heuristics, so compare findings with the rendered tree.

The installed AI SDK 7 exposes ToolLoopAgent and isStepCount(15). Slide 27 and the rubric set the cap used here. The illustrative toolApproval map is implemented with the SDK's needsApproval on applyPatch plus a separate terminal review. The model has no direct write callback. Only the exact response APPROVE in an interactive terminal authorizes one unambiguous replacement in an existing top-level web component. Without a model, npm run qa runs the static tools. Vitest uses a scripted model to check the cap and denial. The browser command uses isolated Chrome sessions and page-scoped DevTools calls.

## Evidence and study notes

- [Mobile feed](docs/evidence/feed-390.png), [upload dialog](docs/evidence/upload.png), [Lighthouse](docs/evidence/lighthouse.png) and [local verification](docs/evidence/verification.png)
- [MCP findings](docs/evidence/audit.json) and [browser tree and trace excerpt](docs/evidence/browser-mcp.txt)
- [Career readiness](docs/career-readiness.md), [four defense scenarios](docs/live-defense.md), [agent rules](AGENTS.md) and [failure journal](AI_FAILURE_AUDIT.md)

[Local integrations](docs/services.md) describes the Firebase emulator, MongoDB, S3-compatible storage, Pusher-compatible events, the Sentry SDK receiver and the local model review. These checks do not verify hosted accounts, CDN access, AWS policies or third-party dashboards. The ordinary suite requires none of these services.

## Measurement context

[Core Web Vitals](docs/evidence/vitals.json) records one automated desktop Chrome run on the local production preview. The test loaded the first image and clicked Like and Verified with web-vitals 6 reporting changes. LCP and INP use milliseconds. CLS is unitless. The DevTools MCP trace used a separate development reload. Neither run describes real users.
