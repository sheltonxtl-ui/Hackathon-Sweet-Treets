'use strict'
const assert=require('node:assert/strict')
const visuals=require('../flavor-engine.js')
const {appearance,fields,readProfile,local,analyze,recipe,plan,tracks,samsoraWav}=require('../samsora-sound.js')
const flavor=require('../api/flavor.js')
const app=require('node:http').createServer((req,res)=>{
 if(req.url==='/api/flavor')return flavor(req,res)
 res.writeHead(404).end()
})
const pudding={sweet:true,tart:false,bitter:false,rich:true,crunchy:false,creamy:true,fizzy:false,chewy:false}
const no=['chocolate pudding','milk chocolate','chocolates','Chocolate mousse','dark chocolate pudding','chocolate chip cookies','cocoa','iced chocolate milk','coconut pudding','baking soda','soda bread','cola flavored gummy','Coca-Cola cake','cola gummies','bubble tea','boba','non-carbonated lemonade','flat Pepsi','no fizz soda','still water','vanilla milkshake','pineapple','strawberry shortcake']
const yes=['Coca-Cola','cola float','pepsi','sprite','orange soda','sparkling watermelon juice','carbonated lemonade','Pop Rocks','popping candy','chocolate pudding with popping candy','fizzy gummies','seltzer','root beer float']
for(const n of [...no,...yes]){
 const p=readProfile(local(n))
 assert.equal(p.fizzy,yes.includes(n),n)
}
assert.deepEqual(local('CHOCOLATE PUDDING!'),pudding)
assert.equal(local('dark chocolate pudding').bitter,true)
assert.equal(local('nut-free chocolate pudding').crunchy,false)
assert.equal(local('coconut pudding').crunchy,false)
assert.equal(local('Mango mochi').chewy,true)
assert.equal(local('Chocolate pudding with crunchy wafers').crunchy,true)
assert.equal(local('bubble tea').fizzy,false)
for(const example of [{...pudding,sweet:73},{...pudding,fizzy:'false'},{...pudding,fizzy:0},{...pudding,other:true},{sweet:true},null])assert.throws(()=>recipe(example))
assert.deepEqual(visuals.KEYS,fields)
assert.equal(visuals.DURATION,12)
assert.throws(()=>visuals.check({color:'#123'}))
for(let mask=0;mask<256;mask++){
 const p=Object.fromEntries(fields.map((k,i)=>[k,Boolean(mask&(1<<i))]))
 const r=plan(recipe(p))
 const {color,seed}=appearance('example',p)
 assert.deepEqual(visuals.check({...p,color,seed}),{...p,color,seed})
 assert.equal(r.index===0,p.fizzy)
 assert.deepEqual(r.profile,p)
}
console.log('Boolean profiles, 256 combinations and '+(no.length+yes.length)+' fizz cases passed.')
// Capture actual calls to effects while rendering. Does not change shipped code.
const events=[]
const instrumented=Function('tracks','events','return '+samsoraWav.toString().replace(/function (bubbles|crumb|pop|foam|scoop|click|zing)\(([^)]*)\)\{/g,"function $1($2){events.push('$1');"))(tracks,events)
function checkSound(name,data){
 events.length=0
 const p=plan(data),bytes=instrumented(p.index,true,p.profile,p.pattern)
 const view=new DataView(bytes.buffer)
 assert.equal(view.getUint32(40,true)/view.getUint32(28,true),9)
 assert.equal(view.getInt32(bytes.length-4,true),0)
 let peak=0
 for(let j=44;j<bytes.length;j+=2)peak=Math.max(peak,Math.abs(view.getInt16(j,true)))
 assert.ok(peak>0&&peak<32767)
 assert.equal(events.includes('bubbles'),data.profile.fizzy,name)
 if(name==='chocolate pudding')assert.equal(events.length,0,events.join(' '))
 console.log(name, '9s, bubble calls',events.filter(e=>e==='bubbles').length)
}
const {vocabulary,remember,forget,modelResult,searchLibrary,normalize}=require('../samsora-sound.js')
assert.deepEqual(searchLibrary().map(item=>normalize(item.name)),tracks.map(normalize))
assert.equal(searchLibrary('dark-chocolate')[0].instrument,'Afterimage')
assert.equal(searchLibrary('CREME BRULEE')[0].name,'Crème brûlée')
assert.equal(searchLibrary('chocolate')[0].name,'Chocolate')
assert.deepEqual(searchLibrary('!!!'),[])
assert.deepEqual(searchLibrary('zorplums'),[])
for(const word of vocabulary.keys()){
 assert.equal(normalize(searchLibrary(word)[0].name),word)
 const p=readProfile(local(word))
 const style=appearance(word,p)
 assert.ok(style.colorName,word)
 assert.equal(visuals.check({...p,...style}).color,style.color,word)
 assert.ok(Object.values(p).some(Boolean),word)
}
console.log(vocabulary.size+' normalized local names and phrases pass structural checks')
for(const label of ['Licorice','liquorice','licorice twists','licorcie','licorise','Twizzlers','Red Vines','red liquorice',' Réglisse ']){
 const p=local(label)
 assert.ok(p.sweet&&p.chewy&&!p.fizzy,label)
}
assert.ok(local('black liquorice').bitter)
assert.equal(local('licorice ice cream').chewy,false)
assert.equal(local('salmiakki').chewy,true)
assert.ok(local('sour strawberry licorice twists').tart)
assert.equal(local('soft cookies').crunchy,false)
assert.equal(local('chocolate pudding without nuts').crunchy,false)
assert.equal(local('licorice, not chewy').chewy,false)
assert.equal(local('popping candy with licorice').fizzy,true)
assert.ok(local('crème brûlée').creamy)
assert.equal(local('mango mochi').chewy,true)
assert.ok(local('gulab jamun').sweet)
assert.ok(local('麻糬').chewy)
assert.equal(modelResult('noname',{identified:false,...pudding,color:'#808080'}),null)
assert.throws(()=>modelResult('name',{identified:true,...pudding,color:'red'}))
assert.throws(()=>remember('name',pudding,'not a color'))
async function colorTests(){
 const cases={
  'dark chocolate':'#582816','chocolate pudding':'#82412b','chocolate cookie':'#82412b',
  'chocolate chip cookie':'#cd8139','blue raspberry ice cream':'#3168db',
  'strawberry ice cream':'#de4367','blue cotton candy':'#3168db','green skittles':'#52ac49',
  'licorcie':'#271c28','black licorice':'#25212a','red licorice':'#d52b40',
  'Pepsi':'#672b1c','pineapple':'#edba21','ube mochi':'#8044a8','mango mochi':'#f2a31d',
  'matcha latte':'#91a949','dragon fruit sorbet':'#d82a83','mint chocolate chip':'#45ba9c',
  'white chocolate':'#fff6e1','coconut pudding without chocolate':'#f4e5c8',
  'blueberry cheesecake':'#355cbb','Grape Fanta':'#8044a8','strawberry shortcake':'#de4367'
 }
 for(const [name,hex] of Object.entries(cases)){
  const a=await analyze(name,{device:false})
  assert.equal(a.color,hex,name)
  assert.ok(a.colorName,name)
  assert.equal(a.seed,(await analyze(name,{device:false})).seed)
 }
 const mango=await analyze('mango mochi',{device:false})
 const grape=await analyze('grape mochi',{device:false})
 assert.notEqual(mango.color,grape.color)
 const original=await analyze('dark chocolate')
 assert.equal(original.seed,47)
 const changed=await analyze('dark chocolate',{color:'#2060F0'})
 assert.equal(changed.color,'#2060f0')
 assert.deepEqual(plan(changed),plan(original))
 assert.equal((await analyze('dark chocolate',{color:'blue'})).color,original.color)
 assert.equal(appearance('unknown mochi',pudding,undefined,'#7216aa').color,'#7216aa')
 assert.equal(appearance('green mochi',pudding,undefined,'#7216aa').color,'#52ac49')
 assert.equal(appearance('lime Skittles',pudding).accents.length,0)
 assert.equal(appearance('lime Skittles',pudding).color,'#75af32')
 for(const name of ['Skittles','M&Ms','gummy bears']){
  const info=await analyze(name,{device:false})
  assert.equal(info.accents.length,6,name)
  remember(name,info.profile,'#112233')
  const saved=await analyze(name)
  assert.equal(saved.color,'#112233')
  assert.equal(saved.accents.length,0)
  assert.deepEqual(plan(saved),plan(info))
  assert.ok(forget(name))
  assert.equal((await analyze(name,{device:false})).color,info.color)
 }
 console.log('Treat colors, explicit overrides, palette resets, seeds and saved colors passed.')
}
async function interpreterTest(){
 for(const item of searchLibrary()){
  const info=await analyze(item.name,{device:false})
  assert.ok(info.preset)
  assert.equal(info.instrument,item.instrument)
 }
 assert.ok((await analyze('nut-free',{device:false})).needsDescription)
 const original=await analyze('dark chocolate')
 remember('dark chocolate',original.profile)
 assert.deepEqual(plan(await analyze('dark chocolate')),plan(original))
 forget('dark chocolate')
 const text='Zorplums'
 const unknown=await analyze(text,{device:false})
 assert.equal(unknown.needsDescription,true)
 const clues=await analyze(text+' chewy sour ribbons with a crunchy coating',{device:false})
 assert.ok(clues.profile.tart&&clues.profile.chewy&&clues.profile.crunchy&&!clues.profile.fizzy)
 remember(text,clues.profile)
 assert.deepEqual((await analyze('ZORPLUMS')).profile,clues.profile)
 assert.ok(forget(text))
 assert.ok((await analyze(text)).needsDescription)
 let creates=0,destroyed=0
 const device=global.LanguageModel
 try{
  global.LanguageModel={availability:async()=>'downloadable',create:async()=>{
   creates++
   return {prompt:async(_,{responseConstraint})=>{
     assert.ok(responseConstraint.required.includes('identified'))
     return JSON.stringify({identified:true,...pudding,fizzy:true,color:'#1d6baf'})
   },destroy(){destroyed++}}
  }}
  assert.ok((await analyze(text)).needsDescription)
  assert.equal(creates,0)
  global.LanguageModel.availability=async()=>'available'
  const result=await analyze(text)
  assert.equal(result.source,'On-device AI')
  assert.deepEqual(result.profile,pudding)
  assert.equal(result.color,'#1d6baf')
  assert.equal(creates,1);assert.equal(destroyed,1)
 }finally{if(device===undefined)delete global.LanguageModel;else global.LanguageModel=device}
 console.log('Aliases, descriptions, corrections, mock device AI and no automatic model download passed.')
}


async function serverTest(){
 const actual=global.fetch,old=process.env.OPENAI_API_KEY
 let requests=0
 global.fetch=async (url,options)=>{
  const body=JSON.parse(options.body)
  assert.equal(body.response_format.json_schema.strict,true)
  const schema=body.response_format.json_schema.schema
  assert.deepEqual(schema.required,['identified',...fields,'color'])
  assert.ok(['identified',...fields].every(k=>schema.properties[k].type==='boolean'))
  assert.equal(schema.properties.color.type,'string')
  requests++
  const profile=requests===1?{...pudding,fizzy:true}:{...pudding,sweet:73}
  return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify({identified:true,...profile,color:'#753312'})}}]})}
 }
 try{
  await new Promise(r=>app.listen(0,'127.0.0.1',r))
  const url='http://127.0.0.1:'+app.address().port
  const ask=name=>actual(url+'/api/flavor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})})
  delete process.env.OPENAI_API_KEY
  assert.deepEqual(await (await ask('chocolate pudding')).json(),{profile:pudding,color:'#82412b'})
  assert.equal((await ask('mochi')).status,503)
  assert.equal((await ask('')).status,400)
  process.env.OPENAI_API_KEY='mock'
  assert.deepEqual((await (await ask('silky cocoa custard')).json()).profile,pudding)
  assert.deepEqual(await (await ask('Silky cocoa custard')).json(),{profile:pudding,color:'#753312'})
  assert.equal(requests,1)
  assert.equal((await ask('invalid response')).status,502)
  assert.equal((await actual(url+'/server.js')).status,404)
  console.log('Mock endpoint, schema, AI correction, cache and fallback passed.')
 }finally{
  global.fetch=actual
  if(old===undefined)delete process.env.OPENAI_API_KEY
  else process.env.OPENAI_API_KEY=old
  app.close()
 }
}
;(async()=>{
 await colorTests();await interpreterTest();await serverTest()
 for(const name of ['chocolate pudding','cola float','mango mochi','licorice','black liquorice',...tracks]){
  const data=await analyze(name,{endpoint:''})
  checkSound(name,data)
  if(name==='Pepsi')checkSound('Pepsi toggled off',{...data,profile:{...data.profile,fizzy:false}})
 }
})().catch(e=>{console.error(e);process.exitCode=1})
