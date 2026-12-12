# AI-assisted development record

## Scope and decisions

OpenAI Codex worked from the supplied assessment brief and the instruction to finish early within the 240-minute maximum. It implemented the app, migration, original SVG and CSS, test harness, documentation and deployment configuration. The product makes no generative AI calls.

Key instructions emphasized a complete two-account journey, server-enforced permissions, preserving rich text, verifying actual behavior and leaving publication to the developer. Codex used PowerShell, local package source, official Supabase and Netlify documentation, TypeScript, Vitest, embedded PostgreSQL and Playwright in Chrome. It inspected rendered captures while refining the layout.

- Chose direct Supabase access with column grants and RLS over another hosted backend. A separate membership rule avoids recursive policies. Exact-email RPCs avoid a readable user directory.
- Converted Markdown tokens directly into structured nodes. An HTML conversion path would have enlarged the trust boundary.
- Used revision predicates and a serialized writer. Overwriting the most recent database version after a conflict was rejected because it could silently lose another person's edits.
- Used a local data transport restricted to tests when no hosted environment was available. This exercised both identities against the real migration without adding demo authentication to the app.

## Corrections and evidence

The first browser run hit a destroyed TipTap instance during initialization. Deferring editor creation exposed a second issue where a selector waited for the first transaction before showing the editor. The final implementation waits for the instance and tracks word count through create/update callbacks. A test-server port conflict led to an in-process Vite server with a temporary port and explicit cleanup.

The first build warned about an 848 KB entry chunk. Dynamic loading reduced it to about 461 KB before compression. Actual captures revealed gaps at the sides of the landscape and an awkward mobile crop. SVG sizing and mobile framing were adjusted.

Seven Vitest tests and the local two-account Chrome journey passed. Tests cover permissions, invalid content, serialization, conflict and retry paths. The production build passed. npm audit reported zero known vulnerabilities at the time of the check. See [PROGRESS.md](PROGRESS.md) for the verification boundary. Real Supabase Auth, PostgREST, Netlify and independent human review remain outstanding.

## Developer to complete after review

- Files and security decisions independently checked — [fill in]
- Changes, tradeoffs accepted or rejected and reasons — [fill in]
- Hosted test date, browser, deployment and actual observed results — [fill in]
- Remaining issues discovered and corrections made — [fill in]
