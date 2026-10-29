# SecureExam v10

Live app: https://secureexam-studio.tangy-nova-5587.chatgpt.site

## Create and share a test

1. Open `/admin` and sign in as the owner. **Create test** asks for name, time and marking.
2. **Upload questions** accepts text-based PDF, ZIP, TXT, CSV or JSON, or pasted numbered MCQs. Review questions and correct answers. Keys at the end or in a separate file are matched by question number. Review the ready, missing-answer and removed counts; correct or remove individual questions. **Next: use N ready questions** saves only questions with answer keys. Missing answers are never guessed.
3. Enter **Number of students**, such as 100, 500 or 1000. Press **Publish & get one link**.
4. Share that test’s common link with the class. Every student taking the same test uses the same URL; it includes a stable `examId`. Each student enters their details, accepts the rules and grants the required permissions. No ChatGPT account or invitation code is needed. The teacher verifies and approves the registration in **Live students → Approve students**. Each registration has separate answers, deadline and result.
5. Use **Create another test** immediately, or open **My tests** to copy any earlier test’s link and manage its students/results. Five simultaneous published tests are covered by API and UI regression tests. Existing student cookies can join another test without signing out.

The limit counts enrolled, non-revoked students, including submitted students. Returning students can continue when full. Revoke/restore and retakes are under **Live students → Joined accounts & access**. Lowering below the joined count is rejected. Paper, policy and limit publish in one database transaction. Existing attempts keep their original snapshots.

## Import an existing paper

```text
1. What is 2 + 2?
A) 2
B) 3
C) 4
D) 5
Answer: C
```

A separate `Answer key` or `उत्तर कुंजी` section with lines such as `1. C` works too. ZIPs can contain the paper and separate key. Limits: 500 MCQs, 10 MB per file, 20 MB expanded total, 50 files and 100 PDF pages. PDFs must contain selectable text. Scans, photo/diagram questions and OCR are unsupported. The parser imports existing questions; it does not generate questions from study material. Extraction is local; only reviewed structured questions are saved to the server. Malformed questions are listed and excluded while usable questions remain available. A blank/unreadable page is disclosed; readable pages still import. Multi-file papers are parsed independently so one file’s key cannot swallow the next file. Completely unreadable imports preserve the old draft. A teacher must still review semantic correctness, complex layouts and image references.

## Exam behaviour and limits

Green means answered, red unanswered, blue current. The unanswered counter and submit review jump to missed questions. Pending answers are saved on the device before sending and removed after a matching server acknowledgement. Versions prevent stale replies overwriting newer answers. Reload recovery cannot extend the server deadline.

New tests use Browser guarded policy. Desktop requires supported camera, entire-screen sharing and fullscreen. Phones use camera and available browser checks; unavailable fullscreen/screen capture is stated explicitly. Detected tab hiding, focus loss, fullscreen exit and media interruption hide questions and require a recheck. Warnings 1 and 2 show one **Resume test** button. It restores the same question, answers and original deadline. Live media tracks are disabled while paused and reused on resume. Unload, block and submission stop tracks; ended or revoked access is requested again only when resuming. Warning 3 blocks the attempt for administrator review, without automatic marks deduction. The timer continues while paused. Fullscreen resumption needs a user click and remains subject to browser permission.

Camera/screen streams stay on the device: no recording, upload, identity recognition or invigilator video view. Local face-presence checks run in a worker. Registration, answers, deadlines, events and results are stored. Browser reports indicate interruptions, not proven misconduct. An owner can review a block or add time with an audit reason. A blocked attempt that grades above the pass threshold is marked **REVIEW REQUIRED**, including exports; the numerical score is not a security clearance. Add-time on an unstarted test is rejected, and unblocking a never-started attempt returns it to the Start flow.

A website cannot disable power/Home buttons, Siri/Gemini/Circle to Search, every overlay, screenshots or second-device use. This is not native managed lockdown, device attestation or a zero-cheating guarantee.

## Implementation and verification

Sites supplies verified ChatGPT identity for the owner at `/admin`; the configured owner email secret authorizes administration. Students register directly using a 30-day Secure/HttpOnly device cookie. The server stores a token hash, never the raw cookie. Candidate APIs require enrollment and attempt ownership; entered email cannot grant administrator access. Existing authenticated candidates remain supported. Keys are excluded from candidate responses. D1 stores settings, admissions, student sessions, attempts, versioned answers, events, enrollment and audit records. Migration `0002_slimy_virginia_dare.sql` adds student sessions; earlier migrations are preserved.

Direct registration does not verify the person’s name, roll or email. Use the same browser and retain its cookies to resume. Duplicate pending claims may exist, but only one normalized university/roll or email can be approved per test. A new claim cannot erase an existing block. If the cookie is lost, the invigilator can issue a one-use recovery code after verifying identity; it transfers the existing session and revokes the old device. Different invented registrations remain possible, so browser identity is not proof of student identity.

See [HANDOVER.md](HANDOVER.md) for exact test evidence and [GAP_ANALYSIS.md](GAP_ANALYSIS.md) for unfinished master-prompt scope. Local 1000-account functional tests are not production throughput measurements. The count is an admission setting; physical-device trials and realistic hosting load checks remain unexecuted.

## Camera presence check (26 October 2026)

Camera-required tests now require two consecutive fresh detections of exactly one face before starting/resuming. During an active attempt, an eight-second continuous absence, multiple detected faces, or very dark/covered image records one warning and pauses through the existing server event flow. Three counted warnings use the exam policy's block/review behavior. A failed/stale detector pauses without a counted warning. Resume reuses live media tracks, reruns the face check and preserves answers and deadline.

Models and runtime are self-hosted. Approximately one reduced-size frame per second is processed by a CPU worker; no camera images or face templates are uploaded or saved. Only event type/detail/time are persisted. This is not identity verification or liveness: photos, video replay and virtual cameras may pass; off-camera people, profile faces and poor lighting can be missed. These signals require teacher review, not an accusation. Physical-device coverage and demographic accuracy are not certified. Unsupported worker/canvas features block the camera check with a retry message.
