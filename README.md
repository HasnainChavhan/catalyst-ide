# Catalyst IDE

A browser workspace for reading a repository, editing related files and reviewing a proposed change before accepting it. Built with React 18, Monaco, Vite and Babel.

[Open Catalyst IDE](https://catalyst-ide.onrender.com/) · [Build and browser checks](https://github.com/HasnainChavhan/catalyst-ide/actions/workflows/workbench.yml) · [Portfolio](https://hasnainchavhan.github.io/)

## Try a real project

1. Choose **Import GitHub** from Overview. Enter `HasnainChavhan/catalyst-ide` and load the tree.
2. Select `src/project.js` and `src/Workspace.jsx`. Choose **Import selected**. Click a filename to switch editors.
3. Press Ctrl+Enter or Cmd+Enter to parse the active file. Syntax diagnostics are independent of model availability.
4. Open **Review** and describe a change. For example, ask for clearer import-limit messages. Inspect **Included context** before using it.
5. Run an on-device review where available, or export a text prompt and paste a complete proposed replacement. Review additions and deletions. Applying changes edits the browser copy only.
6. Add a follow-up task. Use **Workspace** to export all files and tasks. To keep the original repository unchanged, imports never write back to GitHub.

## Runtime and storage

| Feature | Behavior |
| --- | --- |
| Editor | Self-hosted Monaco with worker bundles, syntax highlighting and a plain editor option. Babel parses JavaScript, JSX, TypeScript and TSX. JSON uses a JSON parser. Other formats receive basic text statistics. |
| Imports | Public GitHub tree and immutable blob requests go directly to api.github.com. No token or private repo support. The tree is limited to 3,000 eligible paths, 100 matches per filter and 8 selections per request. Public rate limits apply. Local folder selection depends on browser support. |
| Bounds | 60 files, 100,000 characters per file and 800,000 per workspace. Remote blobs up to 100 KB. Duplicate paths are rejected. Local imports read UTF-8. Folder filters skip common secrets, dependency directories and unsupported extensions. Inspect files yourself before importing. |
| Preview | HTML preview uses a sanitized, sandboxed frame with external resources and scripts disabled. No shell, package installation, code execution service or remote build. |
| Storage | Plaintext local autosave is on by default. File contents and tasks persist only in the current browser profile. Turn autosave off under Backup to remove saved copies and use session memory. Session activity resets on reload. Export before changing devices. |
| Backups | JSON backups include source and tasks in clear text. Protected .catalyst files use Web Crypto with PBKDF2-SHA256 and AES-GCM. A protected restore switches off autosave. It does not delete a previously saved, separate workspace. Keep the passphrase somewhere safe. Legacy single-file JSON imports are supported. |

## AI review and its limits

[Chrome's Prompt API](https://developer.chrome.com/docs/ai/prompt-api) requires a compatible browser, device, language and available storage. The first model download may be large. Catalyst requests it only when you choose to run a review. There is no embedded provider key, remote AI endpoint or paid fallback.

The active file and up to three other files are selected by lexical overlap with the request and active code. This is bounded keyword retrieval. The context panel shows exactly which excerpts are included. Model edits require the entire active file to fit within 6,000 characters. Each supporting excerpt is limited to 1,100 characters.

A planner proposes an approach. A separate developer session receives the plan and proposes replacement text. A reviewer receives both versions and is asked for regression tests and documentation notes. Sessions use the same underlying model. No agent can access the shell, commit, deploy or approve edits. Model output and embedded file instructions are untrusted. Review the diff and run your own project tests. A successful syntax check alone cannot establish correctness.

An exported prompt contains the selected source. Only share it with a provider you trust. Never enter keys, customer data or confidential source on a shared machine.

## Development

Use Node 22.12+ and npm.

```sh
npm ci --ignore-scripts
npm audit --audit-level=high
npm test
npm run dev
npm run build
```

Serve the production bundle with `python -m http.server 8051 --bind 127.0.0.1 -d dist`. With Chrome and Playwright installed, run `python scripts/verify.py` in another terminal. Set SITE to test a deployed URL. Tests use an isolated browser profile. The integration test fetches a public GitHub tree. Unit tests use a model double to verify handoffs and teardown, so they do not measure model quality.

## Deployment

Render serves `dist` after building the main branch. No Firebase project, account authentication or cloud sync is required. A release can be rolled back from Render's deployment history. Back up projects first because older builds only understand the single-file format. Historical prototype components are outside the runtime entry point. The production entry is `src/main.jsx` → `src/Workspace.jsx`.

## Install and work offline

The production site includes a web app manifest and caches the published editor assets after a complete online visit. Wait for **Offline editor ready** before disconnecting. Use your browser's Install option or Add to Home Screen if supported. GitHub API responses and user files are excluded from the service worker cache. Browser autosave and exported backups are separate. Installation does not create a cloud account or sync files between devices.
