import {json,ApiError,sendError,supabase,userFor} from './_supabase.mjs';
const tables=['user_data','shortcut_events','shortcut_tokens','push_subscriptions','chat_usage','statement_ai_usage'];
export default async function handler(req,res){
 try{
  if(!['GET','DELETE'].includes(req.method))throw new ApiError(405,'method_not_allowed','Usa GET o DELETE.');
  const user=await userFor(req);
  if(req.method==='GET'){
   const data={};
   for(const table of tables){
    const columns=table==='shortcut_tokens'?'device_name,created_at,last_used_at':'*';
    const rows=[];
    for(let offset=0;;offset+=1000){
     const page=await supabase(`rest/v1/${table}?user_id=eq.${encodeURIComponent(user)}&select=${columns}`,{headers:{Range:`${offset}-${offset+999}`}});
     rows.push(...page);
     if(page.length<1000)break;
    }
    data[table]=rows;
   }
   return json(res,200,{user_id:user,...data});
  }
  if(req.body?.confirmacion!=='BORRAR')throw new ApiError(422,'confirmation_required','Escribe BORRAR para confirmar.');
  await supabase(`auth/v1/admin/users/${encodeURIComponent(user)}`,{method:'DELETE'});
  return json(res,200,{ok:true});
 }catch(error){return sendError(res,error);}
}
