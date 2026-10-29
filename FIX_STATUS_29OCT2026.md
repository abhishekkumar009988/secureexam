# SecureExam: fixes and verification, 29 October 2026

The four-step flow remains: test details → upload/paste and review → student count → one shared class link. Students use their own saved attempt; the teacher can create another test immediately. No question-generation API key is needed.

## Changes checked in this release

- Up to **1,000 four-option questions**, with an **8 MiB reviewed-paper** allowance. A real 1,000-question PDF with its answer key at the end passes extraction and key matching. Browser review displays 25 questions per page.
- Shared immutable papers replace full paper copies in each new attempt. Question and option shuffling keep the correct key. Existing attempts and old papers remain readable and gradeable.
- Independent drafts per editor tab, conflict detection, strict malformed-input validation, duplicate options/questions and colliding registration labels rejected.
- Active paper reads now enforce the candidate's device session. Missing/stale camera telemetry pauses the test without a cheating penalty. Implausible answer versions are rejected; existing poisoned versions can recover.
- Constant-time admission counters, 1,000-candidate approval batches, college-roster CSV matching and indexed Next-page navigation. Only verified approvals consume seats. A shared link does not verify identity by itself.
- Result release policies are enforced on the server. Expiry grading runs in bounded batches of 25; reporting no longer grades every expired attempt in one request.
- Expired temporary credentials and old unreferenced papers have an admin-only, bounded cleanup action. Student answers, attempts and audit history are retained.
- Updated dependencies: the dependency audit reported **0 known advisories** on 29 October. This is not a claim that the application has no possible vulnerabilities.

## Evidence

**28/28 automated suites passed**, TypeScript passed, and `git diff --check` passed. Tests use the real TypeScript handlers and SQLite migrations, plus simulated device/media behavior. They include an upgrade from a populated legacy database, preserved grading, cursor transitions between pending/approved students, bounded streaming input, maintenance authorization and preserved history.

Desktop Chromium preview: created a test, imported 1,000 pasted questions with a trailing key, moved to page 2/40, saved all 1,000, entered 1,000 seats, published one common link, and immediately opened a blank new-test form. The saved test remained in My tests. These were local synthetic fixtures; production candidates were not created.

### Local HTTP load measurements

The harness runs on one local Node HTTP server with synchronous SQLite. It does **not** represent Cloudflare D1 latency, public internet traffic, TLS or physical browsers. The camera detector is not run in the load generator. Percentiles below describe request latency; concurrency is requests in flight, not a certified number of students.

| Workload | Result | p95 |
| --- | --- | --- |
| 10,000 real registrations, one simulated public IP, concurrency 50 | 10,000/10,000 HTTP 200; 18.36 seconds total | 133.9 ms |
| 10,000 preseeded attempts, 1,000-question paper, heartbeats at concurrency 500 | 10,000/10,000 HTTP 200 | 106.3 ms |
| 10,000 answer saves, concurrency 100 | 10,000/10,000 HTTP 200 | 94.3 ms |
| 1,000 complete paper reads, concurrency 100 | 1,000/1,000 HTTP 200 | 600.4 ms |
| 1,000 submissions, concurrency 100 | 1,000/1,000 HTTP 200 | 289.2 ms |
| Remaining 9,000 expirations in 360 sequential batches | All batches HTTP 200; longest 88 ms | 64.4 ms |
| 100,000 preseeded roster rows, 200 guest requests at concurrency 50 | All HTTP 200 | 211.5 ms |
| 100,000 preseeded roster rows, indexed cursor page | All HTTP 200; median 2.9 ms | 14.5 ms |
| 10,000 heartbeats launched simultaneously | **9,957 HTTP 200; 43 connection resets; 23 responses exceeded 10 seconds** | 8.71 seconds |

The final burst remains a failed stress criterion. Its TCP/OS/load-generator queueing is included. Do not advertise guaranteed 10,000/100,000 simultaneous users from these results. The **100,000-row test seeded records and sampled requests**; it did not launch 100,000 browsers or register all 100,000 through HTTP. Register/approve before the start window and stagger large groups; production certification still requires a distributed staging load test, monitoring, soak and recovery exercises.

The active 10,000-attempt / 1,000-question workload occupied approximately **140 MB** of local SQLite pages after completion (one saved answer per candidate), not a full 10-million-answer dataset. It demonstrates paper deduplication, not the storage ceiling of a fully answered 100,000-student exam. Heartbeats now use three SQL statements, so database write throughput remains an operating consideration.

Raw measurements and rerunnable harness: `tests/load/results/` and `tests/load/README.md`.

## Disposition of the 28 audit findings

| ID | Status | Resolution or remaining limit |
| --- | --- | --- |
| A01 | Fixed | 1,000-question cap aligned across parser, API and editor; actual PDF and shuffled keys tested. |
| A02 | Fixed | 8 MiB paper allowance, byte-based preflight and clear rejection; large long-passage paper tested. |
| A03 | Fixed | Null, arrays and primitive JSON return controlled 400 responses. |
| A04 | Fixed | Duplicate questions and normalized duplicate options rejected by API and import review. |
| A05 | Fixed | Duplicate/empty normalized form keys rejected. Non-Latin-only labels need an ASCII key-bearing label. |
| A06 | Fixed | Bounded answer versions and recovery from legacy extreme versions; durable outbox regression passed. |
| A07 | Mitigated; trust limit remains | Fresh camera telemetry is required for heartbeat renewal. Modified clients can still forge it; no trusted hardware attestation. |
| A08 | Fixed | Another client cannot obtain an active paper or recover an active attempt through the creation route. Expired sessions must resume. |
| A09 | Security limit | Face presence detects absence/darkness/multiple faces; it does not verify a live person or the student's identity. |
| A10 | Platform limit | A website cannot disable OS power/Home controls, assistants, screenshots, every overlay or a second device. |
| A11 | Mitigated | CSV roster matching plus audited bulk approval; teacher must verify the roster and identity. No institutional SSO/OTP service added. |
| A12 | Improved operating limit | 20,000 registrations/minute per exam/public IP with retry information; 10,000 behind one IP tested. Token/recovery abuse limits remain. No unlimited admission promise or global queue. |
| A13 | Fixed bottleneck | Transactional admission/pending counters replace repeated scans. |
| A14 | Fixed bottleneck | Guest/registration paths load only configuration and counters, not the question paper. |
| A15 | Fixed | Declared-size check plus streaming byte cap/cancellation before JSON decode. |
| A16 | Fixed for new attempts | Shared immutable paper and compact ordering/answer key. Legacy data is retained, not rewritten destructively. |
| A17 | Fixed | Scoped per-attempt finalization and batches of 25; report reads do not run global grading. |
| A18 | Still a capacity limit | Burst improved but still fails the 10-second/no-error criterion; measured failures disclosed above. |
| A19 | Reduced | Three SQL statements per ordinary heartbeat instead of four. Durable database writes still require hosted capacity planning. |
| A20 | Fixed bottleneck | Up to 1,000 approvals per bounded batch, transactional seats/uniqueness, one audit record and partial receipts. |
| A21 | Fixed in current UI | Indexed cursor navigation avoids deep OFFSET scans. Legacy offset API remains for compatibility. |
| A22 | Fixed | After Submit, After Exam and Manual release are enforced by the server; After Exam needs a closing time. |
| A23 | Partial | 1,000 questions, 300 PDF pages and clear format/size reporting. Scanned images still need OCR text; diagrams and non-four-option questions need manual review. Never invent missing answer keys. |
| A24 | Existing supervised recovery retained | Late offline work is not silently accepted after the deadline. A local recovery record and audited teacher reopening remain available. |
| A25 | Partial | Separate tab drafts and conflict protection added. Full multi-teacher roles are not implemented; the configured owner administers the Site. |
| A26 | Verification limit | Face controller/model checks remain; physical Android/iPhone/laptop, low-end device performance and fairness testing are not certified. |
| A27 | Fixed known advisories | Dependency updates and audit: 0 known advisories on the checked lockfile. |
| A28 | Partial | Bounded temporary cleanup and local migration/history-preservation test added. Automatic historical retention and a hosted backup-restore drill are not implemented/tested. |

## Before a large real exam

1. Use **My tests → Students & approvals** to select the intended test, match the college roster and approve students before the start window. Share that test's common link.
2. Run a supervised pilot on actual target phones/laptops, including permission denial, camera cover, app switching, phone lock, network loss and resume. A warning is an interruption record for review, not proof of cheating.
3. Exercise a production-like database backup/restore in a separate environment and compare counts, answers, grades and audit records. Export Results/Events for college records; CSV exports alone are not a complete database backup.
4. Obtain measured hosting limits before raising the student count for a large cohort. Managed devices and supervised invigilation are needed if the requirement is strict OS lockdown or stronger identity assurance.
