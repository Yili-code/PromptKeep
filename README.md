# PromptKeep

**Keep prompts and links close at hand.** A private library for reusable prompts and web resources with Google sign-in and cloud sync.

[Launch PromptKeep](https://promptkeep-f16cc.firebaseapp.com) · [Run locally](#run-locally) · [Setup guide](docs/setup.md)

![The link library running in a local PromptKeep preview](docs/resource-library.png)

## Your everyday prompt workflow

**Save a template → fill optional parameters → copy the prompt body.**

Save instructions you use often, add a short description of when to use them, and paste them into your preferred AI tool. PromptKeep stores and prepares prompts; it does not call AI models or require an AI API key.

| Feature | What it does |
| --- | --- |
| Reusable templates | Fill `{{topic}}` when copying. Empty fields preserve their placeholders. |
| One-click copy | Copies only the body, without the title or description. |
| Quick updates | Edit in place or replace the body from your clipboard after confirmation. |
| Recent and frequent sorting | Find prompts by last use or usage count. |
| Resource categories | Organize prompts and links separately. Removing a category returns its resources to Uncategorized. |
| Link library | Save URLs and notes, search, favorite, pin, and switch between cards and a compact list. |
| Link sorting | Sort by creation date, usage, or name, or drag and use the arrow controls in manual mode. |
| Link health | Check links individually or in batches and filter by the last observed result. |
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

Use **Links** in the sidebar to add a URL and optional notes. In **Link Health**, check one link or the current list. The browser tries to read the title and favicon. Sites can restrict cross-origin access, in which case PromptKeep uses a domain and default icon and may show Unable to Verify. Checks run on demand.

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

For a local UI walkthrough without signing in, append `?preview=1` to the development URL. This mode stores test data in the current browser and is excluded from production. Use the Firebase emulators to test cloud-backed workflows.

## Engineering notes

**React 19 · TypeScript · Vite · Tailwind CSS · Firebase · PWA**

- **Account isolation:** prompts, links, and both category collections live under `users/{uid}`. Rules validate ownership, document shape, update types, and category membership. Archived category IDs remain reserved, and their resources resolve to Uncategorized.
- **Copy before bookkeeping:** the clipboard write starts within the user interaction, before recording usage. A failed statistics update does not undo a successful copy.
- **Optional parameters:** repeated names are collected once; values are substituted as text. Empty fields retain the original placeholders.
- **Storage boundaries:** Firestore uses an in-memory cache. Prompt content is not intentionally stored in localStorage; Firebase manages authentication persistence and localStorage holds presentation preferences. Manual link ranks are stored in Firestore. Copied text remains subject to system clipboard history.
- **Website checks:** the browser uses bounded, credential-free requests with redirects disabled. No external proxy processes saved URLs. HTTP status, browser access restrictions, and request failures determine the reported state.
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

See the [changelog](CHANGELOG.md) for release history.

PromptKeep is a personal productivity project. [Report a reproducible issue or suggest an improvement](https://github.com/Yili-code/PromptKeep/issues), including your browser and reproduction steps. Never include private prompts, account details, or authentication tokens.

**License:** this repository does not currently include a license. Source visibility does not grant reuse or redistribution rights. An open-source license requires a separate maintainer decision.
