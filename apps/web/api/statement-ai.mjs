import {json,ApiError,sendError,supabase,userFor} from './_supabase.mjs';
export const config=()=>{
 const key=process.env.STATEMENT_AI_KEY,provider=process.env.STATEMENT_AI_PROVIDER,model=process.env.STATEMENT_AI_MODEL;
 if(!key||!provider||!model)throw new ApiError(503,'ai_not_configured','La IA para extractos no está activada.');
 const bases={gemini:'https://generativelanguage.googleapis.com/v1beta/openai',openai:'https://api.openai.com/v1'};
 if(!bases[provider])throw new ApiError(503,'ai_not_configured','Proveedor de IA no admitido.');
 return {key,model,base:bases[provider]};
};
export default async function handler(req,res){try{
 if(req.method!=='POST')throw new ApiError(405,'method_not_allowed','Usa POST.');
 const user=await userFor(req),{key,model,base}=config(),texto=req.body?.texto;
 if(typeof texto!=='string'||!texto.trim()||texto.length>12000)throw new ApiError(422,'validation_error','El texto debe tener entre 1 y 12000 caracteres.');
 const count=await supabase('rest/v1/rpc/bump_statement_ai_usage',{method:'POST',body:JSON.stringify({p_user:user,p_limit:20})});
 if(count<0)throw new ApiError(429,'daily_limit','Has llegado al límite diario de 20 páginas con IA.');
 const upstream=await fetch(`${base}/chat/completions`,{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model,temperature:0,response_format:{type:'json_object'},messages:[{role:'system',content:'Extrae movimientos bancarios. Devuelve solo JSON con esquema {"movimientos":[{"fecha":"AAAA-MM-DD","concepto":"texto","importe":"importe literal con signo","contraparte":null,"saldo":null}]}. No inventes importes ni fechas. Si dudas, omite la línea.'},{role:'user',content:texto}] }),signal:AbortSignal.timeout(25000)});
 if(!upstream.ok)throw new ApiError(502,'ai_error','No se ha podido interpretar el extracto.');
 const result=await upstream.json();return json(res,200,{message:{content:result.choices?.[0]?.message?.content??''}});
 }catch(error){return sendError(res,error);}}
