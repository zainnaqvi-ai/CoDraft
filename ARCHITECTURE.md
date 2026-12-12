# CoDraft architecture

## Request path

Netlify serves a static React and TypeScript app. Supabase Auth exchanges a reviewer email and password for a session. The browser uses the public project key and the user's JWT to call PostgREST via `@supabase/supabase-js`. PostgreSQL is the source of truth. This keeps deployment to one static site and the existing Supabase project. No admin key or database password enters the build.

- `src/main.tsx` listens for Auth changes. Session storage holds Auth state with a tab-specific storage key. Document data stays in React/TipTap memory until saved to Postgres.
- `Workspace.tsx` fetches only list metadata. Search is debounced and older responses are ignored. Each page requests 21 rows to display 20 and detect another page. Opening a document loads fresh content.
- `Editor.tsx` creates a new editor per document ID. The editor, schema and Markdown parser are loaded on demand. Fonts and SVGs are local. Native dialogs provide focus containment and Escape dismissal.

## Persistence and permissions

[Migration 001](supabase/migrations/001_codraft.sql) creates `documents` and `document_editors`. The former stores a UUID, Auth owner, title, JSONB, revision and timestamps. The latter uses a composite document/editor key. Foreign keys cascade on removal. Indexes support recency, owner and reverse membership lookups.

| Operation | Owner | Shared editor | Other account |
| --- | --- | --- | --- |
| Read, rename, edit | Yes | Yes | No |
| Export accessible content | Yes | Yes | No |
| Permanently delete | Yes | No | No |
| Grant, list or revoke collaborators | Yes | No | No |
| Supply or update ownership, revision or timestamps | No | No | No |

Unauthenticated roles have no table access. Authenticated clients can select allowed rows and insert or update only title and content. The owner defaults to `auth.uid()`. The insert policy checks that identity. Document policies use ownership or a membership visible under a separate, nonrecursive self-only membership policy. The client cannot write membership rows directly. See [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).

Three security-definer RPCs qualify object names, pin an empty search path and check the caller against the document owner. Mutations lock the document row. Sharing matches one confirmed account by exact case-insensitive email, excludes self and caps editors at 20. Only the owner gets the emails of current editors. There is no profile directory. An owner can infer whether an exact address is eligible by attempting to share. Keep registration disabled and use isolated accounts.

## Deletion and export

[Migration 002](supabase/migrations/002_owner_delete.sql) grants DELETE on documents to authenticated users with a dedicated RLS policy requiring ownership. Shared editing confers no delete rights. PostgreSQL cascades deletion to memberships. The workspace asks for confirmation and sends the selected ID and listed revision. Only a returned deleted ID counts as success. Confirmation and the revision guard are client safeguards. Ownership is enforced independently by PostgreSQL.

Export runs entirely in the browser on the open draft. The Markdown serializer escapes user text and emits fixed formatting tags for underline, ambiguous emphasis and heading line breaks. The PDF path prints the existing TipTap DOM with a wrapping text title and print-only layout rules. Both use a sanitized filename suggestion. No untrusted HTML is injected. Revocation or deletion cannot retract previously loaded text or downloaded files.

## Saving and conflicts

TipTap serializes structured nodes. SQL validates allowed node types, child relationships, list and heading attributes, canonical marks, depth and JSONB text size. A trigger advances the revision and edit timestamp.

`useSave.ts` debounces for 850 ms. A single in-flight writer snapshots title and content together and acknowledges only that local change number. If more edits arrived, the writer sends the newer snapshot next. Ctrl/Cmd+S and leaving the editor flush pending work. A failed flush keeps the editor open unless the user explicitly discards edits. Reconnection triggers another attempt. An unload warning is best effort.

The app filters each update by ID and expected revision. Zero rows can mean another edit or lost access. The editor keeps the local draft and offers to create an independent private copy. The revision predicate prevents stale writes from this app. An authorized editor using a different client can omit the predicate and still edit allowed content. Revocation stops subsequent database access but cannot erase text someone already received.

## Import and operational boundaries

TXT becomes paragraphs. A limited markdown-it tokenizer converts supported blocks and emphasis directly to TipTap JSON. No HTML renderer, raw file storage, remote image loading or arbitrary link marks are involved. The client checks UTF-8, type, size, line count, empty and binary content before creation. The database independently validates the resulting document. Production headers restrict scripts to the site and connections to the site and Supabase.

The assessment assumes a small invited team. Auth throttling, limited membership, bounded lists and payload validation reduce accidental abuse. There is no custom per-user write throttle, request gateway or document-count quota. SQL size checks run after parsing. For wider use add upstream rate and request-size limits, recovery snapshots, monitoring and load tests. Search uses a substring scan and pagination may shift during edits. No concurrency capacity or security certification is claimed.

Live merging, cursors, comments, history and binary document conversion would add synchronization or parsing complexity beyond the asynchronous review flow.
