# PromptKeep UI release verification

Production: https://promptkeep-f16cc.firebaseapp.com/

Changes: compact command rows; labelled copy/edit/overwrite actions; delete in an accessible more menu; wider long-text editor with visible save footer; consistent dark tokens, focus states and 44px controls; refined login and responsive layouts.

Verified in Cloud Shell: 13 core tests passed. TypeScript and Vite production build succeeded. Hosting-only deployment completed. No rules, indexes, authentication or database configuration deployment.

Browser checks: 1280x900 desktop, 768x1024 tablet and 360x800 mobile. Long titles and 13,800-character editor tested. No horizontal overflow in mobile list/editor; save footer remained visible. Escape closes more menu and restores focus. Explicit aria-label added to delete button.

Synthetic data workflow checks: required parameter state; complete clipboard output preserving Chinese, newlines, leading spaces and emoji; clipboard overwrite, followed by reopening editor to confirm exact updated content. No production prompt mutations were used for UI testing.

Production verification: existing Google session retained, six original prompts loaded, PWA reload-update succeeded, current bundle index-Ca0oFx4x.js loaded, no browser console errors observed.

Data preservation: all six complete Firestore documents, including metadata and usage history, were byte-for-byte identical before and after deployment. Canonical SHA256: d32085de839234751d1df40a0ff156712909ecf7f0893b745e9b638a66d4300a. Private backups remain in the user's Cloud Shell home at promptkeep-safety/ui-20261127 and are excluded from this source archive.

Protected baseline comparison: domain libraries, Firebase configuration, rules and indexes unchanged. review/ contains original source snapshot and baseline hashes. Only frontend presentation and a development-only fixture changed.

qa.html and tests/ui-preview.tsx use synthetic in-memory data in development mode. Verified dist/qa.html is absent from the published build. No added dependencies. Firebase remains on free Spark plan.

Limitations: physical iPhone/Android devices were not tested; responsive checks used Chrome emulation. Firestore emulator tests were not rerun for this frontend-only release. Existing ACCEPTANCE.md refers to the original release. Vite still reports the existing main bundle above 500kB; build succeeds. Production create/overwrite/delete were deliberately not exercised against real user prompts. Rollback is available through Firebase Hosting release history; original dist is also retained in Cloud Shell.
