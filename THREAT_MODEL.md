# Threat model

| Threat | Implemented control | Residual limit |
|---|---|---|
| Cross-candidate attempt access | Hashed device-token lookup, Secure/HttpOnly cookie, enrollment and ownership; native owner identity stays separate | Shared browser/cookie or native credentials |
| Student impersonation or reset with a new registration | Normalized university/roll uniqueness; persistent attempt/block | Self-declared identity is unverified; invented details can claim a different seat; no automated cookie-loss recovery |
| Reading answer keys | Candidate projection excludes keys | Owner or external paper disclosure |
| Stale/duplicate answer requests | Versioned writes, matching ACK, durable local outbox | Local storage can fail/be cleared; deadlines still apply |
| Seat oversubscription/half publish | Conditional SQL and transactional paper/cap publication | Cap is not throughput evidence |
| Reloading to reset time/block | Server deadline, persistent status/events, snapshot | Client telemetry is not attested |
| Tab/app/fullscreen/media changes | Question hiding, paused live tracks, one-button recheck; stop tracks on unload/block/submit | OS can freeze without delivering events |
| Assistants/overlays/screenshots/second devices | Explicit limits and observable interruption checks | Website cannot reliably prevent these |
| Malicious documents | File/page/entry limits, bounded ZIP extraction, escaped text, PDF eval disabled | Parser dependencies and novel formats |
| Accidental paper replacement | Review, missing-key validation, draft preservation | Owner must verify extracted text and keys |

Events are interruptions, not proof of cheating. No biometric processing is implemented. Administrator review is required before treating an interruption as misconduct.
