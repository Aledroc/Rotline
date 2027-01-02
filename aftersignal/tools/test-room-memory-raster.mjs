import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {knownRoomMemory,roomMemoryKey,partitionVisibility} from '../interiors/room-memory.ts'
import {paintRooms} from '../interiors/render.ts'
import {roomMemoryFixture,observed,ids} from '../tests/room-memory-fixture.ts'
import {zoneAt} from '../interiors/layout.ts'
import {camera} from '../tests/exterior-foot-section-fixture.ts'
globalThis.Path2D=Path2D
const {world,scene,route:{floor,plan,target,door,start,inside,peer,hidden}}=roomMemoryFixture(),p=world.players[ids[0]],q=world.players[ids[1]],k=35,W=1280,H=720
let saved='',writes=0
const storage={getItem:key=>key===roomMemoryKey?saved:null,setItem:(key,value)=>{assert.equal(key,roomMemoryKey);saved=value;writes++}}
const memory=knownRoomMemory(storage),seen=()=>observed(world,scene,floor,p),remember=()=>memory.observe(world,scene,ids[0],plan,floor,seen())
assert(!seen().has(target.id));let known=remember();assert(!known.has(target.id));const writesAtStart=writes
for(let n=0;n<12;n++)remember();assert.equal(writes,writesAtStart,'no per-paint disk writes')
function draw(m,id=ids[0]){
 const actor=world.players[id],xy=camera(actor,k,0),c=createCanvas(W,H).getContext('2d'),walls=[],objects=[]
 c.fillStyle='#41504a';c.fillRect(0,0,W,H)
 paintRooms(world,id,plan,floor,{c,xy,k,rad:32,queue:(p,f)=>objects.push([p,f]),box:()=>{},glow:()=>{},label:()=>{},roomMemory:m},(_,e)=>walls.push(e.id))
 const [x,y]=xy(inside.x,inside.y);return {pixel:[...c.getImageData(Math.floor(x),Math.floor(y),1,1).data],walls,rgba:c.getImageData(0,0,W,H).data}
}
function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const old=draw(undefined),unknown=draw(memory);assert.deepEqual(unknown.pixel,[25,40,44,255]);assert(hidden.every(e=>old.walls.includes(e.id)&&!unknown.walls.includes(e.id)),'actual old never-observed static partitions removed')
const prior=world.geo.changes[door.id];world.geo.changes[door.id]={...prior,open:true};world.t=60;Object.assign(p,inside);assert.equal(zoneAt(floor,p).id,target.id);assert(seen().has(target.id));known=remember();assert(known.has(target.id));const seenInRoom=draw(memory);assert(seenInRoom.walls.some(id=>hidden.some(e=>e.id===id)))
Object.assign(p,start);world.geo.changes[door.id]={...prior,open:false};world.t=100;assert(!seen().has(target.id));known=remember();const remembered=draw(memory);assert.deepEqual(remembered.pixel,[36,53,56,255]);assert(hidden.every(e=>partitionVisibility(floor,e,seen(),known)==='remembered'&&!remembered.walls.includes(e.id)),'only static plan of prior room, no current live hidden walls')
assert(diff(unknown.rgba,remembered.rgba)>100)
const loaded=knownRoomMemory(storage),reloaded=draw(loaded);assert.equal(diff(remembered.rgba,reloaded.rgba),0,'same exact map/life true local saved layout')
const peerSeen=observed(world,scene,floor,q),peerKnown=loaded.observe(world,scene,ids[1],plan,floor,peerSeen);assert(!peerKnown.has(target.id),'other actual profile did not visit')
const ownLife=p.vital.life;p.vital.life++;assert(!loaded.observe(world,scene,ids[0],plan,floor,seen()).has(target.id),'new life no old room');p.vital.life=ownLife
assert(loaded.observe(world,scene,ids[0],plan,floor,seen()).has(target.id));world.t=10;assert(!loaded.observe(world,scene,ids[0],plan,floor,seen()).has(target.id),'observed real tick rollback clears memory')
assert(saved.length<=32768)
console.log('ROTLINE_Q13_MEMORY_FOCUS '+JSON.stringify({plan:plan.id,door:door.id,target:target.id,unknown:unknown.pixel,remembered:remembered.pixel,hidden:hidden.length,actualChangedPixels:diff(unknown.rgba,remembered.rgba),sameReload:diff(remembered.rgba,reloaded.rgba),peerUnknown:true,newLifeUnknown:true,rollbackUnknown:true,steadyWrites:writesAtStart,rows:JSON.parse(saved).rows.length,bytes:saved.length*2}))
