import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {paintRooms} from '../interiors/render.ts'
import {paintRooms as before} from '../interiors/render-baseline-fridge.ts'
import {fridgeFixture} from '../tests/refrigerator-fixture.ts'
import {pharmacyFridgeFixture} from '../tests/pharmacy-fridge-fixture.ts'
import {camera} from '../tests/exterior-foot-section-fixture.ts'
import {fixtureLid,materialize} from '../interiors/supplies.ts'
import {roomOptions,useRoom,exactIntentOf,workRoom} from '../interiors/actions.ts'
import {verify} from '../inventory/ledger.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}};globalThis.document={createElement:()=>createCanvas(1280,720)}
const k=35,W=1280,H=720,ids=['owner','peer']
function draw(api,w,plan,f,id,q){
 const c=createCanvas(W,H).getContext('2d'),xy=camera(w.players[id],k,q),queued=[]
 c.fillStyle='#41504a';c.fillRect(0,0,W,H);performance.clearMarks('rotline.coldDoor')
 api(w,id,plan,f,{c,xy,k,rad:30,queue:(p,paint)=>queued.push({y:xy(p.x,p.y)[1],paint}),box:()=>{},glow:()=>{},label:()=>{},profile:true},()=>{})
 queued.sort((a,b)=>a.y-b.y);for(const q of queued)q.paint()
 return {rgba:c.getImageData(0,0,W,H).data,marks:performance.getEntriesByName('rotline.coldDoor').map(e=>e.detail)}
}
const equal=(a,b)=>Buffer.compare(Buffer.from(a.rgba),Buffer.from(b.rgba))===0
function changed(a,b){let n=0;for(let i=0;i<a.rgba.length;i+=4)if(a.rgba[i]!==b.rgba[i]||a.rgba[i+1]!==b.rgba[i+1]||a.rgba[i+2]!==b.rgba[i+2]||a.rgba[i+3]!==b.rgba[i+3])n++;return n}
const proof=[]
for(const [kind,factory] of [['household',fridgeFixture],['keyed-medical',pharmacyFridgeFixture]]){
 const {world:w,plan,f,fridge,owner}=factory(ids),s=w.store,views=[]
 const stableClosed=()=>{
  const results=[]
  for(let q=0;q<4;q++){
   const a=draw(before,w,plan,f,owner,q),b=draw(paintRooms,w,plan,f,owner,q),repeat=draw(paintRooms,w,plan,f,owner,q)
   assert(equal(a,b)&&equal(b,repeat),'actual existing closed native room pixels exact '+kind+' '+q)
   const m=b.marks.find(m=>m.fixture===fridge.id);assert(m&&!m.open,'actual same visible closed native fixture')
   results.push({q,front:m.frontShown,shape:m.shape})
  }
  return results
 }
 const closed=stableClosed(),closedState=JSON.stringify(s.searched[fridge.id]??[])
 if(kind==='keyed-medical'){
  const option=roomOptions(w,owner).find(x=>x.subject===fridge.id&&x.op==='unlock');assert(option&&!option.reason&&useRoom(w,owner,exactIntentOf(option)));w.t=w.players[owner].job.until;workRoom(w,owner,false)
  assert(w.geo.changes[fridge.id].open&&!s.searched[fridge.id],'actual unlock opens door before loot materialized')
 }else fixtureLid(w,fridge,true)
 const unchangedLedger=JSON.stringify(s)
 for(const {q,front,shape} of closed){
  const a=draw(before,w,plan,f,owner,q),b=draw(paintRooms,w,plan,f,owner,q),repeat=draw(paintRooms,w,plan,f,owner,q),m=b.marks.find(m=>m.fixture===fridge.id),n=changed(a,b)
  assert(equal(b,repeat)&&m?.open&&m.frontShown===front&&m.reach>0&&m.reach<=.52,'actual stable physical front leaf render')
  if(front)assert(n>55,'real visible cabinet front raster changes '+kind+' '+q+' '+n)
  views.push({q,front,shape,changed:n,reach:m.reach})
 }
 assert(views.some(m=>m.front&&m.changed>55));assert.equal(JSON.stringify(s),unchangedLedger,'render reads no stock and changes no physical ledger')
 if(kind==='keyed-medical'){assert.equal(JSON.stringify(s.searched[fridge.id]??[]),closedState);materialize(w,f,fridge)}
 const stock=s.searched[fridge.id].flatMap(id=>s.roots[id].contents)
 fixtureLid(w,fridge,false);stableClosed();assert.deepEqual(s.searched[fridge.id].flatMap(id=>s.roots[id].contents),stock);assert(verify(s))
 proof.push({kind,fixture:fridge.id,plan:plan.id,closedBefore:4,closedAfter:4,openViews:views,unknownNoMaterialization:true,physicalIdsPreserved:true})
}
console.log('ROTLINE_ACTUAL_COLD_DOOR_RASTER '+JSON.stringify(proof))
