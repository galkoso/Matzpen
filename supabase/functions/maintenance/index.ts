import {createClient} from 'npm:@supabase/supabase-js@2.120.0'
Deno.serve(async(req)=>{
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!key||req.method!=='POST'||req.headers.get('authorization')!=='Bearer '+key)return new Response(null,{status:403})
 const db=createClient(Deno.env.get('SUPABASE_URL')!,key)
 const {data,error}=await db.rpc('cleanup_batch')
 if(error)return new Response(null,{status:500})
 if(!data)return Response.json({busy:true})
 if(data.length&&(await db.storage.from('pdf').remove(data)).error)return new Response(null,{status:502})
 // Abandoned uploads from the learning center and the local media store.
 const orphans=await db.rpc('upload_orphans')
 if(orphans.error)return new Response(null,{status:500})
 let total=data.length
 for(const bucket of ['learning','media','thumbs'] as const){
  const names=(orphans.data as Record<string,string[]>)[bucket]
  if(names.length&&(await db.storage.from(bucket).remove(names)).error)return new Response(null,{status:502})
  total+=names.length
 }
 const finish=await db.rpc('finish_cleanup',{total})
 return Response.json({removed:total},{status:finish.error?500:200})
})
