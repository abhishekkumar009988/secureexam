declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    SECUREEXAM_ADMIN_EMAIL?: string;
  }
}
