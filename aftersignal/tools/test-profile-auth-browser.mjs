import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {proofDigest} from '../network/profile-auth.ts'
import {proofKey,validProof} from '../network/profile-proof.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),ids=[randomUUID(),randomUUID()],slots=['protected-a','legacy-b']
world.mobs=[]
// A does not exist until the actual modern join. B is an old saved UUID.
world.players[ids[1]]=spawnHero(world,'mechanic',1);initialize(world)
process.env.ROTLINE_ALLOW_LEGACY_PROFILE_CLAIM='1'
const records=[{count:0,welcome:0,digest:undefined,leaked:false,wrong:false},{count:0,welcome:0,digest:undefined,leaked:false,wrong:false}]
function observer(i){
 return async page=>{
  page.on('websocket',socket=>{
   const url=new URL(socket.url());if(url.pathname!=='/play')return
   if(url.searchParams.get('auth')!=='1'||url.searchParams.get('id')!==ids[i])records[i].wrong=true
   let token,welcomed=false
   socket.on('framesent',({payload})=>{
    if(typeof payload!=='string')return
    const data=JSON.parse(payload)
    if(data.type!=='ProfileProof')return
    token=data.token;const digest=proofDigest(token)
    if(!digest||!validProof(token)||url.href.includes(token)||url.href.includes(digest)||url.searchParams.has('token'))records[i].leaked=true
    if(records[i].digest&&records[i].digest!==digest)records[i].wrong=true
    records[i].digest=digest;records[i].count++
   })
   socket.on('framereceived',({payload})=>{
    const text=payload.toString()
    const packet=JSON.parse(text)
    if(!welcomed&&packet.profileAccess?.state==='protected'){welcomed=true;records[i].welcome++}
    if(token&&text.includes(token)||records[i].digest&&text.includes(records[i].digest)||text.includes('"profileProofs"'))records[i].leaked=true
   })
  })
 }
}
const note=v=>v.page.locator('#profileProtection')
await playtest({world,port:5282},async({open,read,restart})=>{
 const a=await open(slots[0],ids[0],{beforeGoto:observer(0)}),b=await open(slots[1],ids[1],{beforeGoto:observer(1)})
 assert.match(await note(a).textContent(),/защищён/)
 assert.equal(await a.page.locator('#claimProfile').isVisible(),false)
 assert.ok(read().profileProofs[ids[0]]===records[0].digest,'confirmed new actor persisted digest')
 assert.match(await note(b).textContent(),/Старый профиль/)
 assert.equal(read().profileProofs[ids[1]],undefined,'legacy not automatically claimed')
 await b.page.bringToFront();await b.page.locator('#claimProfile').waitFor()
 await b.shot('profile-legacy-option')
 // Explicit cancellation leaves old UUID untouched.
 b.page.once('dialog',dialog=>dialog.dismiss())
 await b.page.locator('#claimProfile').click()
 assert.equal(read().profileProofs[ids[1]],undefined)
 // Owner-enabled and user-confirmed claim is deliberate, not proof of old ownership.
 b.page.once('dialog',dialog=>dialog.accept())
 await b.page.locator('#claimProfile').click()
 await b.page.locator('#claimProfile').waitFor({state:'hidden'})
 assert.match(await note(b).textContent(),/защищён/)
 assert.ok(read().profileProofs[ids[1]]===records[1].digest,'explicit binding durably stored')
 const origin=await a.page.evaluate(()=>performance.timeOrigin),bags=[JSON.stringify(a.me.bag),JSON.stringify(b.me.bag)]
 const initial=[a.frames,b.frames],counts=records.map(r=>r.count),welcomes=records.map(r=>r.welcome)
 await a.page.bringToFront();await a.page.keyboard.down('d')
 const point={x:a.me.x,y:a.me.y}
 await a.wait(p=>Math.hypot(p.x-point.x,p.y-point.y)>.03,'real held movement before restart')
 await restart()
 await a.wait(()=>a.frames>initial[0]&&records[0].count>counts[0]&&records[0].welcome>welcomes[0],'same protected device reconnect',25000)
 await b.wait(()=>b.frames>initial[1]&&records[1].count>counts[1]&&records[1].welcome>welcomes[1],'same explicitly migrated device reconnect',25000)
 await a.page.locator('#task').waitFor({state:'visible'})
 await b.page.locator('#task').waitFor({state:'visible'})
 assert.equal(await a.page.evaluate(()=>performance.timeOrigin),origin)
 assert.equal(JSON.stringify(a.me.bag),bags[0]);assert.equal(JSON.stringify(b.me.bag),bags[1])
 assert.match(await note(a).textContent(),/защищён/);assert.match(await note(b).textContent(),/защищён/)
 assert.ok(!Object.hasOwn(a.world,'profileProofs')&&!Object.hasOwn(b.world,'profileProofs'))
 const stopped={x:a.me.x,y:a.me.y};await a.page.waitForTimeout(600)
 assert.deepEqual({x:a.me.x,y:a.me.y},stopped)
 await a.page.keyboard.up('d')
 for(const [i,v] of [a,b].entries()){
  const key=await v.page.evaluate(k=>localStorage.getItem(k),proofKey(ids[i]))
  assert.ok(validProof(key)&&proofDigest(key)===records[i].digest,'same local capability persisted')
  assert.equal(records[i].leaked,false);assert.equal(records[i].wrong,false)
 }
 await a.page.bringToFront();await a.shot('profile-recovered')
 await a.page.locator('#leaveSession').click();await a.page.locator('#start').waitFor()
 await note(a).waitFor();await a.shot('profile-protected-status')
 console.log('Two native Chromium profiles: new capability, legacy remains unprotected until explicit host-enabled consent, same proof on retry/restart, no held input replay, no token in URL or received game frames, local key preserved')
})

