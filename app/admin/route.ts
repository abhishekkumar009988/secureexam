import {env} from 'cloudflare:workers';
import {getChatGPTUser,chatGPTSignInPath} from '../chatgpt-auth';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const user=await getChatGPTUser();
 if(!user)return Response.redirect(new URL(chatGPTSignInPath('/admin'),request.url));
 if(!env.SECUREEXAM_ADMIN_EMAIL||user.email.toLowerCase()!==env.SECUREEXAM_ADMIN_EMAIL.toLowerCase())return new Response('Administrator access required.',{status:403,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}});
 return Response.redirect(new URL('/#dashboard',request.url));
}
