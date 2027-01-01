import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {fourthBedWorld} from '../tests/fourth-bed-fixture.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {clear,visible} from '../sim.ts'
import {bindScene,traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {findRoute,metres} from '../worldgen/route.ts'
import {playtest} from './playtest.mjs'

// A real saved house/base and its existing actual story. No NPC or map
// logic is changed: the only subject is recipient-specific snapshot state.
const ids=[randomUUID(),randomUUID()],{w:world,scene,npc,at}=fourthBedWorld(ids)
const tracks=[{frames:[],resync:0},{frames:[],resync:0}],own=(p,k)=>Object.hasOwn(p,k)
function nativeTrack(n){return async page=>page.on('websocket',socket=>{
 if(new URL(socket.url()).pathname!=='/play')return
 const t=tracks[n],decoder=snapshotReader(()=>t.resync++)
 socket.on('framereceived',({payload})=>{
  const raw=JSON.parse(payload.toString())
  if(raw.snapshotV1!==1)return
  const p=decoder.read(raw);if(!p?.players)return
  assert.equal(p.campaign.fourthBed,undefined,'durable/private story is never in common frame')
  assert.equal((raw.snapshotPatch??[]).some(op=>op.path.startsWith('/fourthBed')),false)
  t.frames.push({tick:p.t,compact:Array.isArray(raw.snapshotPatch),has:own(raw,'fourthBed'),raw:raw.fourthBed,decoded:p.fourthBed})
 })
})}
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
function actual(read){const w=read();bindScene(w,scene);return w}
function hiddenRoute(w,p,r){
 const candidates=[]
 for(let rad=2;rad<=20;rad+=.8)for(let j=0;j<24;j++){
  const q={x:p.x+rad*Math.cos(j*Math.PI/12),y:p.y+rad*Math.sin(j*Math.PI/12),level:0}
  if(!clear(w,q)||visible(w,q,r))continue
  if(![[-.3,0],[.3,0],[0,-.3],[0,.3]].every(([x,y])=>!visible(w,{...q,x:q.x+x,y:q.y+y},r)))continue
  candidates.push(q)
 }
 // Prefer a short straight real exterior route. Try bounded nearby paths
 // only when the building corner needs a bend, never through closed walls.
 for(const q of candidates)if(traversable(scene,w,p,q,'walk'))return [{x:p.x,y:p.y,level:0},q]
 for(const q of candidates.slice(0,40)){const path=findRoute(scene,w,p,q,'walk',.5,2500);if(path&&metres(path)<=26)return path}
 assert.fail('No physically reachable nearby point hidden from the actual story')
}
async function steer(v,target,read,near=.16){
 await v.page.bringToFront();await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur())
 const k=v.page.keyboard;await k.down('c')
 try{for(let i=0;i<150;i++){
  const dx=target.x-v.me.x,dy=target.y-v.me.y,d=Math.hypot(dx,dy);if(d<near)return
  const score=q=>(q.x*dx+q.y*dy)/Math.hypot(q.x,q.y),ranked=dirs.slice().sort((a,b)=>score(b)-score(a)),snap=actual(read)
  const n=ranked.find(q=>{const len=Math.hypot(q.x,q.y);return traversable(scene,snap,v.me,{x:v.me.x+q.x/len*.10,y:v.me.y+q.y/len*.10,level:0},'walk')})
  assert.ok(n,'native clear step')
  for(const key of n.keys)await k.down(key);await v.page.waitForTimeout(d>.6?120:60);for(const key of n.keys.slice().reverse())await k.up(key)
  await v.page.waitForTimeout(70)
 }assert.fail('native peer path blocked '+JSON.stringify({target,player:[v.me.x,v.me.y]}))}finally{await k.up('c')}
}
const act=async(v,label)=>{await v.page.bringToFront();const buttons=await v.hold(),button=buttons.filter({hasText:label}).first();await button.waitFor();assert.equal(await button.isDisabled(),false,label);await button.click();await v.page.keyboard.press('Escape')}
const seen=(n,from,pred)=>tracks[n].frames.slice(from).find(f=>pred(f.raw,f))
const recent=(n)=>{const a=tracks[n].frames,last=a.at(-1),full=a.findLast(f=>!f.compact);return last&&full&&last.tick-full.tick<55}
await playtest({world,production:true,port:5483,viewport:{width:1280,height:720}},async({open,read})=>{
 const a=await open('fourth-bed-suffix-owner',ids[0],{beforeGoto:nativeTrack(0),enter:false})
 await a.page.locator('#enter').click();await a.page.locator('#task').waitFor({timeout:30000});await a.wait((p,v)=>!!v.fourthBed&&distance(p,at)<.2,'actual visible waiting subject',30000)
 const b=await open('fourth-bed-suffix-peer',ids[1],{beforeGoto:nativeTrack(1)})
 await b.wait((p,v)=>!!v.fourthBed,'actual same visible subject')
 assert.equal(a.world.fourthBed.found,false);assert.equal(b.world.fourthBed.found,false)
 await a.page.bringToFront();await a.page.mouse.move(640,350);for(let n=0;n<3;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(200)
 await a.shot('actual-suffix-before')
 await a.wait(()=>recent(0)&&recent(1),'both independent full baselines ready',12000)
 let from=[tracks[0].frames.length,tracks[1].frames.length]
 await act(a,'Поговорить с Искрой')
 await a.wait(()=>!!seen(0,from[0],r=>r?.found)&&!!seen(1,from[1],r=>r?.found),'actual first discovered packet before periodic keyframe')
 const discovered=[0,1].map(n=>seen(n,from[n],r=>r?.found));for(const p of discovered){assert.ok(p.compact);assert.equal(p.decoded.found,true);assert.equal(p.decoded.rev,p.raw.rev)}
 // Native actions are built from the decoded packet: old reader could not
 // offer this action before the next keyframe after the discovery.
 await a.wait(()=>recent(0)&&recent(1),'both discovery baselines ready',12000)
 from=[tracks[0].frames.length,tracks[1].frames.length]
 await act(a,'Сопровождать Искру')
 await a.wait(()=>!!seen(0,from[0],r=>r?.ownEscort)&&!!seen(1,from[1],r=>r?.phase==='escorting'),'actual owner and peer new compact escort state')
 const owner=seen(0,from[0],r=>r?.ownEscort),peer=seen(1,from[1],r=>r?.phase==='escorting')
 assert.ok(owner.compact&&peer.compact);assert.equal(owner.decoded.ownEscort,true);assert.ok(owner.decoded.canPause&&owner.decoded.bedWhy)
 assert.equal(peer.decoded.ownEscort,false);assert.equal(peer.decoded.canPause,false);assert.equal(peer.decoded.bedWhy,undefined)
 assert.equal(a.world.fourthBed.ownEscort,true);assert.equal(b.world.fourthBed.ownEscort,false)
 await a.shot('actual-suffix-owner-escort')
 await b.page.bringToFront();await b.page.mouse.move(640,350);for(let n=0;n<3;n++)await b.page.mouse.wheel(0,-100);await b.page.waitForTimeout(180)
 const snap=actual(read),story=snap.campaign.fourthBed,start={x:b.me.x,y:b.me.y,level:0},path=hiddenRoute(snap,start,story)
 const before=tracks[1].frames.length
 for(const q of path.slice(1))await steer(b,q,read)
 await b.wait(()=>!b.world.fourthBed&&!!seen(1,before,(_,f)=>!f.has),'occluded peer loses optional story while owner retains it')
 const omitted=seen(1,before,(_,f)=>!f.has)
 assert.ok(omitted.compact,'first omission is actual compact frame, not repaired by keyframe')
 assert.equal(omitted.decoded,undefined);assert.equal(a.world.fourthBed.ownEscort,true)
 const after=actual(read);assert.equal(visible(after,b.me,after.campaign.fourthBed),false);assert.ok(distance(b.me,after.campaign.fourthBed)<45)
 await b.shot('actual-suffix-peer-occluded')
 const gap=omitted.tick-tracks[1].frames[tracks[1].frames.indexOf(omitted)-1].tick
 assert.ok(gap>=1&&gap<=3)
 assert.equal(tracks[0].resync+tracks[1].resync,0)
 console.log('ROTLINE_ACTUAL_FOURTH_BED_SUFFIX '+JSON.stringify({nativeProfiles:2,source:npc.origin,discoveredCompact:discovered.map(p=>p.tick),escortCompact:[owner.tick,peer.tick],ownEscort:owner.decoded.ownEscort,peerEscort:peer.decoded.ownEscort,ownBedWhy:!!owner.decoded.bedWhy,peerBedWhy:!!peer.decoded.bedWhy,omittedCompact:omitted.tick,omissionGapTicks:gap,physicallyOccluded:true,peerWalkedMetres:distance(start,b.me),pathMetres:metres(path),ownerStillVisible:true,resyncs:0}))
})
