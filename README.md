# SecureExam — Blitz deployment package

This repository is the cleaned deployment package for SecureExam.

- Runtime: Node.js 22
- Build: `pnpm build`
- Container entrypoint: `node scripts/blitz-entry.mjs`
- Public port: `PORT` (defaults to 8080)
- Persistent exam/admin data: `/data`

The Dockerfile installs dependencies, builds the app, applies local D1 migrations to persistent storage, starts the local Worker runtime, and exposes it through the public proxy.
