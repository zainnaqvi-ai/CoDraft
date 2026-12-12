# CoDraft

*A shared space for better ideas.*

[Open CoDraft](https://codraft-workspace.netlify.app) · [Architecture](ARCHITECTURE.md) · [Local setup](#local-setup)

CoDraft is an invite-only editor for teams that write and revise documents at different times. Start with a blank page or import notes, share a draft by email, and reopen it to see a teammate’s edits. The live app requires an existing account.

![CoDraft editor with a saved document, formatting tools, export and sharing](screenshots/editor.png)

## Features

- **Write and organize.** Search by title, switch between owned and shared documents, and format headings, bold, italic, underline and lists. Undo and redo are built in.
- **Save and recover.** Autosave shows its status. Press Ctrl+S or Cmd+S to save immediately. If another editor saved first, keep your changes in a separate copy.
- **Control access.** Owners can grant or revoke editing access for an existing account. Only the owner can permanently delete a document. PostgreSQL enforces those permissions.
- **Import and export.** Import UTF-8 TXT or Markdown as an editable document. Owners and editors can download the current draft as Markdown or choose **Export → Print / Save as PDF**.

**Local screenshots with test data** · [Sign-in](screenshots/signin.png) · [Sharing](screenshots/share.png) · [Mobile library](screenshots/mobile-list.png) · [Mobile editor](screenshots/mobile-editor.png)

## Local setup

CoDraft uses React, TypeScript, Vite and TipTap with Supabase Auth and PostgreSQL. Use Node.js 24, npm and a hosted Supabase project. The commands below run in PowerShell from the project root.

### 1. Configure Supabase

1. In the [Supabase dashboard](https://supabase.com/dashboard), enable email and password sign-in under **Authentication → Sign In / Providers**. Disable public registration and anonymous sign-ins.
2. Under **Authentication → Users → Add user → Create new user**, create a confirmed account. Create a second one to try sharing. Use dedicated test accounts for automated checks.
3. For a fresh project, open **SQL Editor → New query** and run [001_codraft.sql](supabase/migrations/001_codraft.sql). Run [002_owner_delete.sql](supabase/migrations/002_owner_delete.sql) in a second query. **Apply each migration once.** If the first is already installed, run only the second. It enables owner deletion without changing existing rows.
4. Enable the Data API for `public`. Keep `codraft_private` unexposed and row-level security enabled on both tables.
5. Copy the project URL from **Connect** and the [publishable key](https://supabase.com/docs/guides/api/api-keys) from **Settings → API Keys**.

### 2. Install and run

```powershell
npm.cmd ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Set these two values in `.env.local`. Vite embeds them in the browser bundle. Never use an admin key, database password or service-role credential.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

```powershell
npm.cmd run dev
```

Open the URL printed by Vite, usually [localhost:5173](http://localhost:5173). Sign in with the account you created. Restart Vite after changing environment variables.

## Tests and production build

| Command | Purpose |
| --- | --- |
| `npm.cmd test` | Run Vitest checks for imports, exports, validation and database permissions in embedded PostgreSQL. |
| `npm.cmd run test:browser` | Run Playwright with installed Google Chrome. The tests simulate Auth and HTTP against a local database. |
| `npm.cmd run test:hosted` | Exercise real Supabase Auth and Data API permissions using the optional setup below. |
| `npm.cmd run build` | Type-check and build the static app in `dist`. |
| `npm.cmd run preview` | Preview the production build locally. |

For the hosted test, copy `.env.review.example` to `.env.review` and enter the two test logins there. Keep that file private. The test creates a temporary document, checks sharing, revocation and owner-only deletion, then deletes that document. An interrupted run may leave the temporary document behind.

For Netlify, import the repository, set the two `VITE_` variables above and deploy from the project root. [netlify.toml](netlify.toml) sets the build command, publish directory, routing and response headers. Rebuild after changing the variables.

## Limits and recovery

- Reopen a document to see edits from other users. CoDraft does not merge live changes or keep version history. Deletion is permanent.
- Wait for **Saved** before closing a tab. If saving fails, keep the tab open, reconnect and retry. Unsaved edits stay in memory and can be lost if the tab closes or the session expires.
- Documents support 120-character titles, up to 20 editors and 512 KiB of serialized JSONB. Imports accept `.txt`, `.md` and `.markdown` files up to 100 KiB and 4,000 lines. Dense formatting can reach the document size limit sooner.
- Markdown import supports headings, emphasis, lists and line breaks. HTML remains inert. PDF and DOCX imports are unsupported. Markdown underline uses `<u>`, which some readers display literally. PDF output uses the browser print dialog.
