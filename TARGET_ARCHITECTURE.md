# Architecture for this increment

Verified owner identity reaches the Worker through the Sites gateway; `/admin` uses native sign-in. Owner APIs manage draft/published paper, capacity and review. Direct student registration creates a scoped 30-day Secure/HttpOnly cookie backed by a hashed D1 token. Cookie principals can never authorize owner APIs, even if their self-entered email matches the owner. Candidate APIs resolve enrollment and an owned attempt. Existing native candidate identities remain compatible. D1 is authoritative for timing, grading, blocks and acknowledged answers.

The browser parses an existing paper locally and sends reviewed MCQs. Publication batches admission, primary configuration, draft configuration and audit writes. Existing attempts retain their snapshot. Candidate changes enter an attempt-scoped local outbox before transmission; matching version acknowledgements remove entries. Browser lifecycle/focus/media/fullscreen signals hide content. Live media tracks pause and resume without recreating permission requests. Unload, block and submit stop them. The warning view restores per-attempt question/marks from local storage, server answers and the unchanged deadline; its Resume test click restores required browser capabilities before asking the server to resume. Queued security events finish before media is enabled again.

Heartbeats are staggered over 20–25 seconds, avoid overlapping requests and omit the question bank from routine polling. The server requires recheck after a long heartbeat gap. Native assessment clients, managed devices and measured production capacity would be separate future work, not silently claimed by this web deployment.

Primary platform references reviewed:
- https://developer.chrome.com/docs/web-platform/page-lifecycle-api
- https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode
- https://developer.apple.com/videos/play/wwdc2020/10005/
- https://developers.cloudflare.com/d1/platform/limits/

Student registration atomically creates the hashed session and seat under the current admission cap; normalized university/roll is unique. A client-generated random registration nonce makes lost-response retries idempotent and is removed from local pending storage after attempt acknowledgement. The raw session token is not returned in JSON or stored in D1. Self-declared registration is not verified identity, and cookie loss has no automated device-transfer recovery.
