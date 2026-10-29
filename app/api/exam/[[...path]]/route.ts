import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../../chatgpt-auth';
import { handleApi } from '../../../../server/api';
export const dynamic='force-dynamic';
async function handle(request:Request){const user=await getChatGPTUser();return handleApi(request,{DB:env.DB!,SECUREEXAM_ADMIN_EMAIL:env.SECUREEXAM_ADMIN_EMAIL},user)}
export const GET=handle;
export const POST=handle;
