# Reported bug fixes — 25 October 2026

| Reported issue | Implemented behavior | Verification |
|---|---|---|
| One student used up the shared link | One reusable common link; independent candidate sessions/attempts; test-specific approved seat limit | 1000 local candidate flows |
| Unverified registration, roll squatting, changed-roll block bypass | Pending registrations; bulk teacher approval; verified roll/email uniqueness; legacy identity protection | Audit/edge/session/limit tests |
| Cleared cookie or different phone starts a fresh test | Teacher issues a one-use recovery code; original user, answers, timer and block retained; old device revoked | Recovery and retry tests |
| Phone interruption restarts registration or repeatedly requests live media | Saved attempt route and question restored; one Resume button; live streams reused, ended access reacquired | Device and phone simulations |
| Multiple devices save simultaneously; stale heartbeat still writes | Active client lease and freshness checks; pause/recheck on missed heartbeat | API and edge tests |
| Expired abandoned attempts remain active | Server reconciles deadlines and grades saved answers when accessed/reported | 1000 expiry grading test |
| No supervised recovery after deadline | Teacher can reopen with reason; previous grade retained; cheating block preserved | Reopen/history race tests |
| New paper returns old completed result / old cohort fills new test | Separate publication ID, enrollment and count per test; old running attempts stay resumable | Audit and publication tests |
| Reports stop at 1000 attempts or 200 events | Cursor pagination and complete exports with exam/attempt/roll identifiers | 1001 results, 251 events, UI export |
| Same question/option order for everyone | Per-attempt shuffle, answer-key mapping preserved; positional answer choices kept stable | Edge key checks |
| No common opening/closing time | Optional schedule enforced by server; close-joining control | Schedule tests |
| Student sees admin menu/shortcut | Student-only shell and route/action guards; admin APIs still authorize on server | Student-view tests and Chromium Ctrl+K |
| Real result/export says demo or sample | Server result label, real identifiers and submission data; no sample-result export | UI/export tests |
| Question numbers are missing without notice | Import review warns about numbering gaps; missing/conflicting answer keys block publishing | PDF/import tests |
| Late offline answers are erased | Seven-day local recovery record, clear ungraded warning and teacher review path | Outbox handling and source review |
| No problem-report reference | Candidate saves BUG reference; teacher can resolve it; candidate can read response | Ticket/API/UI tests |
| Next button / crowded setup | Four-step admin setup; actual candidate Continue to rules verified | Setup tests and Chromium preview |

21/21 local suites passed; type checking passed. These results do not certify production concurrency or physical phone behavior. Hardware power buttons, OS assistants, screenshots, second devices and trusted anti-cheating attestation cannot be controlled by this web app. See HANDOVER.md for exact coverage and limits.
