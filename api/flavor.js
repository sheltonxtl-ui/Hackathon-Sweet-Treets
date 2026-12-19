// Optional server-side handler. Static builds use local profiles and on-device AI.
const {appearance,normalize,known,modelSchema:schema,instructions,modelResult}=require('../samsora-sound.js')
const cache=new Map()
let reset=0,requests=0
module.exports=async function flavor(req,res){
 const send=(code,body)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body))}
 if(req.method!=='POST')return send(405,{error:'POST only'})
 if(req.headers['sec-fetch-site']==='cross-site'||!/^application\/json\b/i.test(req.headers['content-type']||''))return send(403,{error:'Expected same-origin JSON'})
 let name
 try{
  let body=req.body
  if(body===undefined){
   const chunks=[];let size=0
   for await(const chunk of req){size+=chunk.length;if(size>1024)return send(413,{error:'Body too large'});chunks.push(chunk)}
   body=Buffer.concat(chunks).toString()
  }
  if(typeof body==='string')body=JSON.parse(body)
  if(typeof body?.name!=='string')throw Error()
  name=normalize(body.name)
  if(!name||name.length>100)throw Error()
 }catch{return send(400,{error:'Invalid name'})}
 if(known.has(name)){
  const profile=known.get(name)
  return send(200,{profile,color:appearance(name,profile).color})
 }
 if(cache.has(name))return send(200,cache.get(name))
 if(!process.env.OPENAI_API_KEY)return send(503,{error:'No server key configured'})
 if(Date.now()>reset){requests=0;reset=Date.now()+60000}
 if(++requests>20)return send(429,{error:'Demo request limit'})
 try{
  const response=await fetch('https://api.openai.com/v1/chat/completions',{
   method:'POST',signal:AbortSignal.timeout(7500),
   headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({
    model:process.env.OPENAI_MODEL||'gpt-4.1-mini',store:false,max_completion_tokens:220,
    messages:[{role:'system',content:instructions},{role:'user',content:JSON.stringify({treat:name})}],
    response_format:{type:'json_schema',json_schema:{name:'flavor',strict:true,schema}}
   })
  })
  if(!response.ok)throw Error()
  const choice=(await response.json()).choices?.[0]
  if(choice?.finish_reason!=='stop'||choice.message?.refusal)throw Error()
  const result=modelResult(name,JSON.parse(choice.message.content))
  if(!result)return send(200,{identified:false})
  if(cache.size>=256)cache.delete(cache.keys().next().value)
  cache.set(name,result)
  send(200,result)
 }catch{send(502,{error:'Profile unavailable'})}
}
