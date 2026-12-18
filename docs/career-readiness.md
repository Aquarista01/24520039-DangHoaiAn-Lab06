# Six skills demonstrated in Replay

1. **Strict Typing & Runtime Schemas.** In packages/contracts.ts, Post is inferred from PostSchema. The feed hook checks unknown events before they can affect rendering. TypeScript alone cannot validate network data.
2. **Modern Component Architectures.** Account.tsx owns dialog state. feed.ts separates subscription cleanup from list rendering in Posts.tsx. This keeps typing independent of auth subscriptions and preserves per-post state across insertions.
3. **Robust Backend & Security.** apps/api/app.ts derives the author from a verified identity. storage.ts signs a bounded PUT, checks the owner's key prefix and pins a private object revision for inspection. image.ts validates the signature and decodes pixels before the object can reach the CDN. These checks address different trust boundaries.
4. **Automated CI/CD & Observability.** .github/workflows/ci.yml checks compilation, lint, tests and packaging before review. observability.tsx enables optional Sentry tracing and Core Web Vitals. A local trace describes one run. Field behavior requires real traffic.
5. **AI Verification Discipline.** tests/agent.test.ts forces repeated tool calls to exercise the step cap and verifies that declining an edit leaves the file unchanged. AI_FAILURE_AUDIT.md links actual failures to corrections.
6. **MCP Tooling & Accessibility.** scan.ts inspects source controls. agent/browserTools.ts reads rendered names through Playwright MCP. Comparing both views catches differences between JSX expressions and the actual accessibility tree.
