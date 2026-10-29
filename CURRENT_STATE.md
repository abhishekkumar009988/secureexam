# Current state — 29 October 2026

SecureExam retains its public Sites app, Vinext/Cloudflare Worker, D1 database, native owner authentication and existing records. The normal administrator flow is four steps: details → PDF/ZIP/text import and review → student count → one common link. New publication creates a separate test/cohort; running old attempts keep their saved paper and timer.

Students register directly without ChatGPT. Unverified claims wait for the teacher to check college records and bulk approve them in Live students → Approve students. Only approved registrations consume the configured seats. Verified roll/email uniqueness prevents duplicate approval; pending claims cannot reserve a roll or bypass a block. Identity verification is a teacher responsibility, not an automated OTP or ID-verification service.

Attempts preserve answers, question position, deadlines and three-event blocks. One active client lease, heartbeat freshness and server ownership checks protect writes. Device recovery uses a teacher-issued, one-use 15-minute code, rotates the private cookie and keeps the original attempt/block. The first two browser interruptions offer Resume; the third blocks for teacher review. Supported camera streams are paused/reused, ended streams need reacquisition.

Reports paginate all results/events/audits; exports fetch every page and include exam, attempt and roll identifiers. Expired attempts finalize on their own access or in bounded admin batches; report reads no longer grade all expired exams at once. Teachers can reopen a submitted attempt with a recorded reason, preserving its prior result. Students can save a BUG reference and read the teacher's response.

See HANDOVER.md and AUDIT_FIXES.md for verification and remaining limits. Browser signals are not trusted hardware attestation. Physical phones and production capacity at 1000 simultaneous students have not been certified.

The latest hardening supports 1,000 questions / 8 MiB reviewed papers, immutable shared paper versions, independent tab drafts with revision conflict checks, active-paper read leases, bounded input/version validation, transactional seat counters, 1,000-student roster approval batches, cursor-based roster navigation and server result-release policies. See FIX_STATUS_29OCT2026.md for all 28 audit dispositions and actual load-test failures/limits. 28 automated suites pass.
