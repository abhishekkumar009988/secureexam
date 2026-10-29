import { shell } from '../server/shell';
export const dynamic='force-dynamic';
export async function GET(){return new Response(shell,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Permissions-Policy':'camera=(self), microphone=(self), display-capture=(self), fullscreen=(self), window-management=(self)','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff'}})}
