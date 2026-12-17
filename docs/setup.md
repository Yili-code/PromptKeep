# Firebase setup

Use your own Firebase project or emulators for local development.

## Configure your instance

1. Create a Firebase project and register a Web App.
2. Enable Google under Authentication and set the support email. Add local and deployed hostnames to Authorized domains, including `localhost` or `127.0.0.1` when used.
3. Create a Cloud Firestore Standard database named `(default)`. Choose a suitable region; the original instance uses `asia-east1`.
4. Copy `.env.example` to `.env.local` and set all four `VITE_FIREBASE_*` variables from your Web App configuration. Use your project's Firebase auth domain.
5. Deploy the included Firestore rules and indexes to your own project before testing cloud writes.

Firebase Web App configuration is delivered to browsers; access protection comes from Authentication and Firestore rules. Never put service-account keys, OAuth client secrets, or deployment tokens in `VITE_*` variables. Environment files other than `.env.example` are ignored by Git.

## AI suggestions for links

Threads and Instagram share resolution runs on a Cloudflare Worker and is compatible with Firebase Spark. In `functions/wrangler.jsonc`, set the Firebase project ID and allowed Hosting origins. Run `npm ci --prefix functions` and `npm run deploy --prefix functions`, then set `VITE_SOCIAL_POST_ENDPOINT` to the deployed Worker's HTTPS URL ending in `/resolve`. Build Hosting with that setting and deploy Firestore rules before Hosting so links with empty names can be saved. The Worker verifies Firebase ID tokens and fetches only supported public Threads and Instagram post URLs.

Enable [Firebase AI Logic with the Gemini Developer API](https://firebase.google.com/docs/ai-logic/get-started?platform=web) in the Firebase console. Set `VITE_LINK_AI_MODEL` to a [model that supports URL context](https://firebase.google.com/docs/ai-logic/url-context). Register the production Web App with [App Check and reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider), then set `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` to the public site key for the Hosting domains. Set both variables in the build environment and rebuild after changing them. Leave the model variable empty to use the existing title lookup.

In **New link**, paste a public article URL. Confirm **Name** and **Notes** reflect the article. Paste a second URL before the first completes and verify only the latest suggestion appears. Edit either field while a suggestion is loading and verify your edit is preserved on save. Confirm a page Gemini cannot retrieve still saves with manual details.

## Optional emulators

Install Java 21. Set project ID `demo-promptkeep` and `VITE_USE_EMULATORS=true` in a separate local environment configuration. All four Web App configuration fields must be non-empty for initialization.

```sh
npx firebase emulators:start --only auth,firestore --project demo-promptkeep
```

Run `npm run dev` in another terminal. The development app uses Auth port 9099 and Firestore port 8080 only when the emulator flag is enabled. Use the Auth emulator test flow rather than real Google credentials. Stop manually running emulators before running `npm run test:rules` to avoid port conflicts.

## Deploy your own instance

The checked-in `.firebaserc` and `npm run deploy` target **`promptkeep-f16cc`**. For your own instance, explicitly select your project instead:

```sh
npx firebase login
npm run test:rules
npm run build
npx firebase deploy --only firestore:rules,firestore:indexes,hosting --project YOUR_PROJECT_ID
```

Build with your own environment configuration: Vite embeds it at build time. Hosting serves `dist` as a single-page application. Keep the service worker's auth-route exclusion. Verify Google sign-in on the actual deployed hostname, including mobile browsers and installed PWAs where applicable.

The original instance targets the Spark plan. Do not enable paid services or upgrade billing as part of this setup. Free quotas are finite; check the [official Firebase plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans) before deploying your own instance.

## Manual checks

- Sign in, create a prompt, refresh, and confirm persistence.
- Sign in on another device and confirm sync.
- Copy with one parameter empty; confirm its placeholder remains and title/description are excluded.
- Sign out and confirm the previous account's library clears from the interface.
- Check installation and clipboard permissions in supported browsers.

See the [existing acceptance checklist](../ACCEPTANCE.md) for additional checks.

## Resource library rollout and recovery

The resource library adds owner-scoped links and two category collections. Prompt categories are optional for older documents. New queries use existing single-collection access patterns and require no composite index changes or prompt backfill.

Before deploying, record the live Hosting version and active Firestore ruleset. Apply the compatible Firestore rules first, then publish the production build to Hosting. Verify the new build with Google sign-in, an existing prompt, and disposable test resources. Roll back Hosting to the recorded version if a frontend regression blocks use. Keep the compatible rules if users have already assigned prompt categories; compare live document shapes before restoring older rules.
