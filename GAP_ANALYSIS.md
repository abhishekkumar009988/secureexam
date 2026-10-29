# Scope and gaps

| Requirement | Status | Boundary |
|---|---|---|
| Simple admin and one common link | IMPLEMENTED | Four-step UI, backend tests and isolated browser walk-through |
| Student count, isolated candidate attempts | IMPLEMENTED | Atomic seat guard; 1000 local functional flows |
| PDF/ZIP/paste papers | PARTIAL | Text MCQs and keys; no scanned/image/diagram questions or OCR |
| Missed question colours/review | IMPLEMENTED | Palette, counter, jump links, submit warning |
| Durable answer retry and server timing | IMPLEMENTED | Device outbox, version ACK, server deadlines |
| Student joins without ChatGPT | IMPLEMENTED | Scoped device cookie; name/roll/email are self-declared; teacher-verified one-use recovery |
| Warning/resume recovery | IMPLEMENTED | Warnings 1/2, saved question/answers/deadline, live media reuse, third-event server block; simulated profiles |
| Browser interruption handling | PARTIAL | Observable events only; physical devices untested |
| Immutable running paper | IMPLEMENTED | Per-attempt snapshot |
| Native Android/iOS/SEB managed lockdown | NOT IMPLEMENTED | Web cannot control OS buttons/assistants |
| Zero cheating/device attestation | NOT IMPLEMENTED | Hostile clients can forge browser telemetry |
| Multiple named, simultaneously open tests | IMPLEMENTED | Per-test shared URL, admissions, approvals and attempts; five-test API/UI verification |
| Multiple owner roles / separate concurrent drafts | NOT IMPLEMENTED | Single owner and one current authoring draft |
| 1000/1500/2000 production load/soak | NOT EXECUTED | No production latency, saturation or recovery benchmark |
| Face presence | IMPLEMENTED, limited | Local face count/darkness check; grace period, pause and server warning. No identity/liveness or recording; photos/replay can pass. |
| AI question generation | NOT APPLICABLE | Latest request uses existing papers |

This increment addresses the requested simple web flow. It does not certify the entire aspirational saved master prompt as complete.
