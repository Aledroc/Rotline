import fs from 'node:fs'
const s=new WebSocket('ws://127.0.0.1:9341/session')
await new Promise(r=>s.onopen=r)
let n=0
function call(method,params={}){
 return new Promise((ok,no)=>{
 s.onmessage=e=>{let m=JSON.parse(e.data);if(m.id===n)m.error?no(m.message):ok(m.result)}
 console.log(method);s.send(JSON.stringify({id:++n,method,params}))})
}
const wait=t=>new Promise(r=>setTimeout(r,t))
await call('session.new',{capabilities:{}})
try{
let context
const run=async expression=>(await call('script.evaluate',{target:{context},expression,awaitPromise:true})).result?.value
async function snap(name){fs.writeFileSync(name+'.png',Buffer.from((await call('browsingContext.captureScreenshot',{context})).data,'base64'))}
for(let i=0;i<1;i++){
context=(await call('browsingContext.create',{type:'tab'})).context
await call('browsingContext.setViewport',{context,viewport:{width:1100,height:700}})
await call('browsingContext.navigate',{context,url:'http://127.0.0.1:5175',wait:'none'})
await wait(2400)
await run('document.querySelector("#choose").click()')
await wait(400)
await snap('globe')
await run('document.querySelector("#search").value="55.79, 49.12";document.querySelector("#find").click();document.querySelector("#accept").click();document.querySelector("#enter").click()')
await wait(1200)
console.log(await run('document.body.innerText'))
for(let j=0;j<4;j++){
await snap('district'+j)
await run("onkeydown({code:'KeyX'})")
await wait(180)
}
}
}finally{await call('session.end');s.close()}

