# Verification — SecureExam hardening, 29 October 2026

Current release: see [FIX_STATUS_29OCT2026.md](FIX_STATUS_29OCT2026.md) for 28/28 suites, the 1,000-question PDF/browser flow, local HTTP load results and all audit dispositions. The sections below retain earlier evidence and explicit platform limits.

## Executed

`npm test`: 26/26 suites passed on the final source tree. The runner executes every test suite, including updated legacy tests, against actual TypeScript API handlers and all committed migrations using local SQLite, plus a simulated DOM/media layer. `npx tsc --noEmit` and `git diff --check` passed.

- API authorization, private answer keys, ownership, grades, expiry, persistent block and revocation.
- 1000 anonymous registrations; concurrent approvals fill exactly 500 seats, then a raised limit admits 1000. These are functional races, not hosted throughput measurements.
- 1000 distinct join/start/answer/heartbeat/submit flows and cross-user denials.
- Full pagination of 1001 results and 251 events; UI export contains all 1001 results with identifiers.
- Independent new test/cohort, old active attempt recovery, atomic publication, rollback on injected database failure, same publication retry.
- Missing heartbeat pauses answer writes; second browser cannot take a live lease.
- Pending roll claims, verified duplicates, legacy null identity fields, concurrent duplicate approvals, registration rollback.
- One-use recovery, retry after lost response, old-device revocation, unchanged saved progress and block, logout.
- Expired abandoned grading, supervised reopen, prior result history, concurrent reopen retry.
- Android/iPhone/iPad and desktop Chrome/Safari capability simulations: media consent/denial, warnings 1/2, Resume, stream reuse/reacquisition, freeze/background/reload, third-warning block, question hiding, split-sized viewport and Escape.
- Question palette, missed-question navigation, durable answer outbox and failed retries.
- Actual PDF.js text extraction, PDF/TXT ZIP, Hindi answer key, missing/conflicting keys, numbering gap warning, file size/type limits and unreadable PDF failure.
- Four-step Next flow, count/publication, student-only navigation including Ctrl/Cmd+K, problem report and result-history access.

Current desktop Chromium preview: guest portal → filled candidate details → Continue to rules works. No ChatGPT/student admin controls are displayed; Ctrl+K does not expose admin UI. HTTP preview cannot verify production Secure-cookie or real device permission behavior. API tests separately verify the cookie flags and authorization. No temporary browser QA files are shipped.

The atomic test deliberately injects a database error; the malformed PDF fixture prints an indexing warning. Both are intentional failure-path tests.

## Additional v10 verification

- Five complete create/upload/count/publish flows without waiting for older attempts; explicit old-test links, admissions, approvals and closures stay independent.
- The same anonymous student cookie joins and starts two distinct tests; old answers remain unchanged. Revoked/ready/expired attempts cannot hijack another test’s explicit link.
- Actual PDF.js extraction from a 200-question, multi-page PDF with a key only at the end and a blank cover. Missing middle question excluded while usable questions remain.
- Text fixtures with 30/50/100/200/500 MCQs, inline/table/unheaded/numeric keys, multiple files with separate internal keys, ambiguous external keys and partial-file failures.
- Report pagination stays live and ignores delayed replies after switching tests; roster/summary responses cannot replace another selected test’s admissions.
- Owner preview heartbeats do not redirect the administrator workspace or resurrect an old attempt after publishing a new one.
- Audit cases B01–B18: local regression checks of routing, action validation, shuffle reference protection, mobile rotation/zoom, highlighting, real reporting, ticket identity, print CSS and true start timestamps. Print dialog/output is still unverified on physical browsers.
- Blocked passing scores are flagged for review. Paused API responses no longer deliver questions. CSV prefix handling covers leading control characters; downstream spreadsheet execution is untested.

## Remaining limits

- Physical Android, iPhone and laptop permission, power-button, assistant and OS-overlay trials: not executed.
- Hosted 1000-user throughput, latency, bandwidth, soak and failover benchmarks: not executed. The student count is an admission limit, not a hosting capacity guarantee.
- No native OS lockdown, trusted device attestation, screenshot/second-device blocking, recorded video, identity recognition or liveness verification. Local face-presence checks are implemented.
- A hostile client can suppress or forge browser events; teacher review and institutional identity checks remain necessary. Browser interruption detection cannot guarantee zero cheating.
- Text PDFs/MCQs are supported. Scanned PDFs need OCR outside this app; unreadable pages/files are disclosed, while other readable questions can continue. The saved 30_Aptitude_Questions.pdf was retrieved and run through actual PDF.js extraction: all 30 questions and all 30 trailing boxed-key answers matched; Q23 mapped to B (Receive), with no dropped questions. Section headings no longer contaminate the previous option. No AI-generation API key is needed for upload/paste.
- Offline answers reaching the server after the deadline are not graded automatically. A local recovery record is retained for 7 days for teacher review; a supervised reopening is audited.

For a real large cohort, run a pilot on the actual student devices and a production-like load/recovery test before relying on a claimed concurrency level.

Each editor tab now has an independent draft with revision conflict protection. Published tests remain independent. Full multi-teacher roles are not implemented.

### Camera presence regression

- `tests/face-presence.cjs`: start/resume gates, freshness, temporal grace, missing/multiple/covered face events, technical non-penalty, warnings 1/2/3, preserved answer/deadline/media.
- `tests/face-monitor.cjs`: actual controller with explicit worker/video fakes, stale result isolation and cleanup.
- Real inference browser QA uses a public portrait fixture and synthetic canvas video, not a physical webcam. Physical Android/iPhone/laptop camera and fairness coverage remain unverified.

Real browser CPU inference returned 1 face / 2 faces / no_face / dark for four known fixtures. A continuous synthetic camera triggered covered-camera and missing-face incidents after the grace period and recovered on the same stream. Reproduction: tests/browser/README.md. No production candidates were created during camera QA.
