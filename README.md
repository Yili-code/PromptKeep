# PromptKeep

**Keep your prompts ready to use.** A personal prompt library with Google sign-in, cloud sync, and reusable `{{parameters}}`.

[Launch PromptKeep](https://promptkeep-f16cc.firebaseapp.com) · [Run locally](#run-locally) · [Setup guide](docs/setup.md)

![PromptKeep workflow: save, fill optional parameters, copy](docs/workflow.svg)

## Your everyday prompt workflow

**Save a template → fill optional parameters → copy the prompt body.**

Save instructions you use often, add a short description of when to use them, and paste them into your preferred AI tool. PromptKeep stores and prepares prompts; it does not call AI models or require an AI API key.

| Feature | What it does |
| --- | --- |
| Reusable templates | Fill `{{topic}}` when copying. Empty fields preserve their placeholders. |
| One-click copy | Copies only the body, without the title or description. |
| Quick updates | Edit in place or replace the body from your clipboard after confirmation. |
| Recent and frequent sorting | Find prompts by last use or usage count. |
| Google sign-in and sync | Access the same library on desktop and mobile. |
| Installable PWA | A dark, responsive interface for supported home-screen installations. |

The current interface is in **Traditional Chinese**. Google sign-in is required for the hosted library; there is no guest workspace.

## Try it

1. [Open PromptKeep](https://promptkeep-f16cc.firebaseapp.com) and sign in with Google.
2. Create a prompt with a title, an optional description, and this body:

   ```text
   Explain {{topic}} to {{audience}}.
   Include one example and three common mistakes.
   ```

3. Copy it and fill the parameters you need. Unfilled fields stay as placeholders. Paste the result into your AI tool.

Clipboard access depends on browser permissions and a secure context. The app offers manual text selection if copying fails. Online access is required for library operations; installing the PWA does not enable offline editing.

## Run locally

Use **Node.js 24** (see [.nvmrc](.nvmrc)) and npm. The package minimum is Node.js 22.18.

```sh
git clone https://github.com/Yili-code/PromptKeep.git
cd PromptKeep
npm ci
```

Copy `.env.example` to `.env.local` and fill in the Web App configuration from **your own Firebase project**. Enable Google Authentication and create Firestore. Follow the [setup guide](docs/setup.md) for domains, rules, and deployment boundaries.

```sh
npm run dev
```

Open the URL printed by Vite. Without Firebase configuration, the sign-in page renders with sign-in disabled.

For a local UI walkthrough without signing in, open `/qa.html` on the development server. This existing preview uses sample data and temporary in-memory edits. It is excluded from the production build and does not demonstrate cloud sync.

## Engineering notes

**React 19 · TypeScript · Vite · Tailwind CSS · Firebase · PWA**

- **Account isolation:** prompts live at `users/{uid}/prompts/{id}`. Firestore rules require the matching authenticated UID and validate document fields and update types.
- **Copy before bookkeeping:** the clipboard write starts within the user interaction, before recording usage. A failed statistics update does not undo a successful copy.
- **Optional parameters:** repeated names are collected once; values are substituted as text. Empty fields retain the original placeholders.
- **Storage boundaries:** Firestore uses an in-memory cache. Prompt content is not intentionally stored in localStorage; Firebase manages authentication persistence and localStorage holds the sort preference. Copied text remains subject to system clipboard history.
- **PWA cache:** the service worker precaches the app shell, does not runtime-cache APIs, and excludes Firebase auth routes from navigation fallback.

Titles support 120 Unicode characters, descriptions 300, and bodies 800 KiB of UTF-8 text. Prompts display as text, not rendered Markdown.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

Firestore integration tests require **Java 21** and use an isolated demo project:

```sh
npm run test:rules
```

See [ACCEPTANCE.md](ACCEPTANCE.md) for the manual checklist. A local build does not verify production Google sign-in, mobile installation, or deployed Firestore rules.

## Status and feedback

PromptKeep is a personal productivity project. [Report a reproducible issue or suggest an improvement](https://github.com/Yili-code/PromptKeep/issues), including your browser and reproduction steps. Never include private prompts, account details, or authentication tokens.

**License:** this repository does not currently include a license. Source visibility does not grant reuse or redistribution rights. An open-source license requires a separate maintainer decision.
