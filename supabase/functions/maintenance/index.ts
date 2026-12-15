import {createClient} from 'npm:@supabase/supabase-js@2.120.0'
Deno.serve(async(req)=>{
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!key||req.method!=='POST'||req.headers.get('authorization')!=='Bearer '+key)return new Response(null,{status:403})
 const db=createClient(Deno.env.get('SUPABASE_URL')!,key)
 const {data,error}=await db.rpc('cleanup_batch')
 if(error)return new Response(null,{status:500})
 if(!data)return Response.json({busy:true})
 if(data.length&&(await db.storage.from('pdf').remove(data)).error)return new Response(null,{status:502})
 const finish=await db.rpc('finish_cleanup',{total:data.length})
 return Response.json({removed:data.length},{status:finish.error?500:200})
})
