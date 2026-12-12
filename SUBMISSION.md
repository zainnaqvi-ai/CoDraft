# CoDraft · Ajaia LLC assessment

A shared space for better ideas.

- Live deployment — [insert tested Netlify HTTPS URL]
- Walkthrough — [insert accessible 3–5 minute video URL and update WALKTHROUGH_URL.txt]
- Source — [insert repository URL if used] and the reviewed source archive in the Drive folder
- Reviewer access — [provide the two isolated logins privately to authorized reviewers]. See [account setup](README.md#1-configure-the-isolated-supabase-project). No signup or purchase is required for reviewers.

## Included

- React/TypeScript application, original graphics, dependency lockfile, environment templates and Netlify configuration
- PostgreSQL migration, local tests and opt-in hosted smoke test
- [Setup and reviewer flow](README.md), [architecture](ARCHITECTURE.md), [AI workflow](AI_WORKFLOW.md), [verification status](PROGRESS.md), [walkthrough outline](WALKTHROUGH.md) and [video placeholder](WALKTHROUGH_URL.txt)
- Local Chrome captures with test data showing [sign-in](screenshots/signin.png), [editing](screenshots/editor.png), [sharing](screenshots/share.png), [mobile library](screenshots/mobile-list.png) and [mobile editing](screenshots/mobile-editor.png)

## Working locally

Create, rename, autosave, search and reopen documents. Apply headings, bold, italic, underline and both list types. Import TXT or Markdown, grant or remove editing access, and recover from failed or conflicting saves. Seven automated checks plus a two-account browser journey passed using local PostgreSQL with simulated Auth and HTTP.

## Pending and limitations

The hosted database, final deployment, reviewer access and video require developer completion and verification. Collaboration is asynchronous. Unsupported Markdown may become plain text. There is no live merge, version history or durable offline draft queue.

With another 2–4 hours, prioritize recoverable draft snapshots with clear retention rules, then test recovery under session expiry and slow connections.

## Final packaging

Use one restricted Google Drive folder. Include the reviewed source ZIP, final notes and tested links, walkthrough video or link, and restricted reviewer access instructions. Confirm folder and video access from a reviewer account. Exclude environment files with real values, local IDE and Git metadata, dependencies and build output.
