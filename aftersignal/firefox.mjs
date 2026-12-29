import fs from 'node:fs'
const s=new WebSocket('ws://127.0.0.1:9339/session')
await new Promise(r=>s.onopen=r)
let n=0
function call(method,params={}){
 return new Promise((ok,no)=>{
 s.onmessage=e=>{let m=JSON.parse(e.data);if(m.id===n)m.error?no(m.message):ok(m.result)}
 s.send(JSON.stringify({id:++n,method,params}))})
}
const wait=t=>new Promise(r=>setTimeout(r,t))
await call('session.new',{capabilities:{}})
try{
let context
const run=async expression=>(await call('script.evaluate',{target:{context},expression,awaitPromise:true})).result?.value
async function snap(name){fs.writeFileSync(name+'.png',Buffer.from((await call('browsingContext.captureScreenshot',{context})).data,'base64'))}
for(let i=0;i<2;i++){
context=(await call('browsingContext.create',{type:'tab'})).context
await call('browsingContext.setViewport',{context,viewport:{width:1100,height:700}})
await call('browsingContext.navigate',{context,url:'http://127.0.0.1:5175',wait:'complete'})
await wait(550)
if(!i)await snap('menu')
await run('document.querySelector("#enter").click()')
await wait(600)
console.log(await run('document.body.innerText'))
}
await snap('game')
await run("onkeydown({code:'KeyE'})")
await wait(250)
await run("onkeydown({code:'KeyW'});onkeydown({code:'KeyD'})")
await wait(1250)
await run("onkeyup({code:'KeyW'});onkeyup({code:'KeyD'})")
await wait(150)
await run("onkeydown({code:'KeyD'})")
await wait(820)
await run("onkeyup({code:'KeyD'})")
await wait(180)
await run("onkeydown({code:'KeyE'});onkeydown({code:'Tab',preventDefault(){}})")
await wait(300)
await snap('loot')
console.log(await run('document.body.innerText'))
}finally{await call('session.end');s.close()}

