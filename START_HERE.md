# SecureExam source — start here

Source snapshot: c2908a0cd522b6abd66ec79580a03a939df24144
Export date: 29 October 2026

This ZIP contains the current application source, frontend assets, database migrations,
lockfile, automated tests, local load-test results and existing technical reports.
It is a source-code export, not an independently deployable build or a production database backup.
Dependencies, local secrets, student data and development databases are not included.

## Where to deploy

Recommended target: Cloudflare Workers + Cloudflare D1.
The current code already uses Cloudflare Worker bindings and D1, through ChatGPT Sites.
Use https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
and https://developers.cloudflare.com/d1/get-started/ for the current platform setup.

This snapshot still depends on Sites hosting. Before standalone deployment:

1. Replace the Sites owner sign-in with independently verified administrator authentication.
   The current app/chatgpt-auth.ts trusts headers inserted by the Sites platform.
   Never trust those headers when supplied directly by an internet client.
   Review app/admin/route.ts and app/api/exam/[[...path]]/route.ts with that change.
2. Replace Sites build/runtime integration with the standalone Worker configuration for
   the pinned framework version. Use your own Cloudflare account and resource identifiers.
3. Create a D1 database, bind it as DB, and apply the included drizzle migrations in order.
   These migrations create schema; they do not transfer existing production records.
4. Configure SECUREEXAM_ADMIN_EMAIL as a server-side secret and verify authorization.
   Keep local mock identity and test-only audit headers out of any public deployment.
5. Build, check Worker bundle/CPU limits, and validate admin sign-in, shared student links,
   admissions, answer saves, reconnect, warnings, submission and result release in staging.

The ZIP is not a one-click Cloudflare/Vercel/Netlify deployment. Do not deploy the current
trusted-header authentication unchanged outside Sites. GitHub Pages cannot host this backend.

## Free hosting and load

Cloudflare Workers Free currently includes 100,000 dynamic requests per day.
D1 Free includes 5 million rows read/day, 100,000 rows written/day and 5 GB total storage.
Limits were checked on 29 October 2026; recheck before operating a real exam:
https://developers.cloudflare.com/workers/platform/limits/
https://developers.cloudflare.com/d1/platform/pricing/

The active browser sends a heartbeat every 20–25 seconds. For 1,000 continuously active
students over one hour, that is roughly 144,000–180,000 heartbeat requests alone, before
answer saves and other operations. A free allowance is therefore insufficient for that
workload in the current implementation. A smaller pilot still needs measured quota and
CPU checks. No hosting plan guarantees that every device or network will never lag.

Do not use the student-count setting as a claim of supported simultaneous users.
The local 10,000-request burst had 43 connection resets; 100,000 live browsers were not tested.
See FIX_STATUS_29OCT2026.md and tests/load/README.md for evidence and limitations.
The current question cap is 1,000; older README sections may describe prior release limits.

## Source and development

Use the Node.js engine and exact pnpm version recorded in package.json.
The lockfile is pnpm-lock.yaml. Commands available after installing dependencies:

    pnpm test
    pnpm build
    pnpm dev

These are the existing project's commands; build/dev remain coupled to the Sites integration
until it is adapted as above. package.json's start command runs a LOCAL Wrangler server and
is not a public production deployment command.

No new functional changes or test reruns were made just to create this ZIP.
The GitHub upload was not completed. You can upload this extracted source to your own repository.
