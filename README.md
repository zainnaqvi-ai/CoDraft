# CoDraft

*A shared space for better ideas.*

CoDraft is a small, invite-only document editor for asynchronous teamwork. Create and rename documents, format text, import notes, search by title, and give a second account editing access. Owners can remove editors and permanently delete documents. Everyone with access can export Markdown or print to PDF.

React and TypeScript run in a Vite SPA. TipTap edits structured JSON, Supabase Auth supplies the user identity, and PostgreSQL enforces access via the Supabase Data API. Netlify serves the static build. No separate application server, AI API or paid dependency is required.

## 1. Configure the isolated Supabase project

### Upgrade an existing 001 installation

1. In the [Supabase dashboard](https://supabase.com/dashboard), open **CoDraft → SQL Editor → New query** as the project administrator.
2. Paste the entire [002_owner_delete.sql](supabase/migrations/002_owner_delete.sql) file, including `begin` and `commit`. Click **Run** once. Skip this step if 002 is already applied. Do not rerun 001.
3. Confirm success. The migration adds an owner-only DELETE policy and grants the DELETE operation to the authenticated role. It does not change any rows. No restart or new environment variables are needed.
4. Run `npm.cmd run test:hosted` with the reviewer environment described below. Use only a disposable document when manually checking deletion.

### Fresh project only

Use a fresh assessment project without personal data. The developer performs these steps once. Reviewers only need the deployed URL and the two demo logins.

1. Open **CoDraft** in the [Supabase dashboard](https://supabase.com/dashboard). Under **Authentication → Sign In / Providers**, enable Email with passwords. Disable **Allow new users to sign up** and anonymous sign-ins. Save. See [Auth settings](https://supabase.com/docs/guides/auth/general-configuration).
2. Under **Authentication → Users → Add user → Create new user**, enter a dedicated demo email and a unique strong password. Enable **Auto Confirm User** and create the user. Repeat for a second account. For example, use `reviewer-a@example.test` and `reviewer-b@example.test`, or two controlled assessment addresses. No invitations or mail delivery are needed. Keep credentials in a restricted handoff outside Git and rotate them after review.
3. Open **SQL Editor → New query**. Run [001_codraft.sql](supabase/migrations/001_codraft.sql) once on the fresh schema, then run [002_owner_delete.sql](supabase/migrations/002_owner_delete.sql) in a separate query. Confirm `documents` and `document_editors` appear in Table Editor with RLS enabled. Do not add permissive policies.
4. Confirm **Data API** is enabled with `public` exposed. Leave `codraft_private` unexposed. The migration grants authenticated access to the required tables, columns and three RPCs.
5. Copy the **Project URL** from **Connect** and the **Publishable key** from **Settings → API Keys**. Use `https://<project-ref>.supabase.co` and the `sb_publishable_…` value. The client expects this hosted format. Do not use a secret key, service role, database password or legacy JWT key. See [Supabase API keys](https://supabase.com/docs/guides/api/api-keys).

## 2. Run on Windows

Use Node.js 24, npm, Git and PowerShell. Open the repository root in PyCharm. In its terminal run

```powershell
Set-Location E:\CoDraft
npm.cmd ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Edit `.env.local` in PyCharm. Replace both placeholders with the project values from step 5.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

```powershell
npm.cmd run dev
```

Open the local URL printed by Vite, normally [localhost:5173](http://localhost:5173). Restart Vite after changing the environment. Missing or invalid configuration disables sign-in. The project includes no fallback accounts or local document store.

## 3. Verify

```powershell
npm.cmd test
npm.cmd run test:browser
npm.cmd run build
npm.cmd run preview
```

- Vitest runs import/serialization checks and executes the migration in embedded PostgreSQL (PGlite) with simulated Auth identities. No hosted credentials are needed.
- Playwright needs installed Google Chrome. It starts a temporary Vite server, substitutes test-only Auth and HTTP responses, runs SQL as two users, and saves local captures under `test-results`. This is independent of your hosted project.
- Build runs TypeScript checks and produces `dist`. Preview serves that directory locally. Stop a running server with Ctrl+C.
- To check locked packages against the npm advisory registry run `npm.cmd audit`.

### Check the hosted database

With the two accounts created, copy the optional template once.

```powershell
if (-not (Test-Path .env.review)) { Copy-Item .env.review.example .env.review }
```

Set both emails and passwords in `.env.review` only. Quote values containing `#`. Use dedicated reviewer accounts. These variables have no `VITE_` prefix. Run

```powershell
npm.cmd run test:hosted
```

This opt-in check uses real Supabase Auth and the Data API. It creates one temporary document, checks private access, sharing, formatted edits, protected metadata, revisions and revocation. A direct delete as B must affect zero rows. The test re-shares its document and deletes it as A, verifying that the sharing record disappears too. An interrupted run may leave its own test document. Keep both environment files out of submissions. The hosted test does not exercise the deployed frontend.

### Reviewer journey

1. Sign in as A. Click **New document**, replace the title and press Enter. Apply headings, bold, italic, underline and both list styles. Use Ctrl+S or wait for **Saved**. Return to Documents, refresh and reopen it.
2. Import a second private file using **Import file**. Try a UTF-8 `.txt`, `.md` or `.markdown` file up to 100 KiB and 4,000 lines. Example Markdown is below.

```markdown
# Workshop notes

**Owner** and *editor*

- Collect ideas
- Pick a topic

1. Draft
2. Review
```

3. Open the first document, choose **Share**, enter B's full email and select **Add**. No email is sent. Leave the imported document private.
4. In a separate private browser window sign in as B. Verify only the shared item appears in **Shared with me** and the private title is absent from **All documents**. Edit the shared document and wait for **Saved**. B has no Share control.
5. A should reopen the document to see B's changes. Remove B in **Share**. Refresh B's list and check the document is gone. An already opened copy cannot save over the original after revocation.

### Export and delete

- Open a document as its owner or editor. Choose **Export** (download icon on phones) to export the current draft, including edits still awaiting save. **Markdown (.md)** downloads a UTF-8 file with the title as the first heading. Underline uses `<u>`. Readers that disable inline HTML may show formatting tags literally.
- **Print / Save as PDF** opens the browser print dialog. Select **Save as PDF**, turn off browser headers and footers if shown, then save. The browser controls the final filename and page settings.
- In the workspace, use **… → Delete → Delete permanently** on an owned document. This permanently removes the document and its sharing records. Choose **Cancel** to keep it. If someone edited it after the list loaded, refresh the list and review their changes before trying again.

## 4. Publish after independent review

Create an **empty private GitHub repository** and grant reviewer access if needed. Inspect what will be committed, including hidden files. From the initialized project on `main` run

```powershell
git status --short
git add .
git diff --cached --stat
git commit -m "Build CoDraft collaborative editor"
git remote add origin https://github.com/YOUR_ACCOUNT/CoDraft.git
git push -u origin main
```

Replace the sample remote before running. For an extracted source archive run `git init -b main` first. No credentials belong in Git.

1. In Netlify choose **Add new project → Import an existing project → GitHub**. Authorize the repository and select `main`.
2. Use the repository root, build command `npm run build` and publish directory `dist`. [netlify.toml](netlify.toml) sets Node 24, the SPA fallback and response headers. See [Netlify's Vite guide](https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/).
3. Before deploying, add only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to Netlify environment variables for the production build. These two values are public in the client bundle. Redeploy after any change.
4. Deploy, open the HTTPS URL in a clean browser and repeat the reviewer journey. Update [SUBMISSION.md](SUBMISSION.md) and [WALKTHROUGH_URL.txt](WALKTHROUGH_URL.txt) before packaging. Share the single Drive folder with the intended reviewers.

After committing the reviewed source and final notes, regenerate the submission ZIP from tracked files only.

```powershell
git archive --format=zip --prefix=CoDraft/ -o CoDraft-final.zip HEAD
```

## Limits and recovery

- Editors can change titles and content. Only owners manage sharing. Up to 20 editors per document, 120 title characters, 512 KiB of serialized PostgreSQL JSONB and a nesting depth of 16. Dense imports can reach the document limit before the file limit.
- Markdown supports headings (levels 1–3), emphasis, lists and line breaks. Code becomes text. Links, images and HTML stay inert. No PDF or DOCX support.
- Changes are asynchronous. Refresh the list and reopen to see other people's edits. Conflicting saves stop and offer **Save a copy**. There is no automatic merge, version history or trash folder.
- Wait for **Saved** before closing. On failure, keep the tab open, reconnect and use Retry. Unsaved edits live in memory and can be lost on forced close, session expiry or browser failure. Sign-in persists across refresh in the current tab. Sign in again for a new session.
- See [architecture](ARCHITECTURE.md), [AI workflow](AI_WORKFLOW.md) and [verification status](PROGRESS.md).
