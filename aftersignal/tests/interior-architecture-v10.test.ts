import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {inflatePlan,type PackedPlan} from '../worldgen/plan-codec.ts'
import {prepareBuilding,zoneAt} from '../interiors/layout.ts'
import {zoneContains} from '../interiors/facade-aprons.ts'
import {inShape,distance2,segmentDistance2} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {local,world,mid} from '../interiors/geometry.ts'
import {floorCoverage} from '../interiors/coverage.ts'
import {interiorPath,logicalAccess} from '../interiors/navigation.ts'
import {INTERIOR_VERSION,FACADE_INTERIOR_VERSION,type InteriorVersion,type Interior,type SiteContext} from '../interiors/model.ts'
import type {Plan} from '../worldgen/scene.ts'
const families=[['city',['1056616220','158670754','1057614982','1057614986','298497551']],['rural',['978469681']]] as const
const sources=families.map(([file,ids])=>{const m=JSON.parse(gunzipSync(readFileSync('geo/'+file+'.json.gz')).toString()),plans:Plan[]=m.base.plans.map((p:PackedPlan)=>inflatePlan(p)),b=m.base,ctx:SiteContext={seed:b.header.seed,home:b.places[0]?.plan,clinic:b.places[4]?.plan,cot:b.cot,case:b.case,spawn:b.spawn,roles:new Map(b.places.filter((q:{plan?:string,kind?:string})=>q.plan&&q.kind).map((q:{plan:string,kind:string})=>[q.plan,q.kind]))};return {plans,ctx,ids}})
// Exact aggregate hashes captured BEFORE the change at verified main e50c4de,
// 10 actual floor records × 9 historical versions including actual hospital,
// police, homes, office, retail. Zero historical edits allowed.
const hashes=['aa1f3d5c30f6c39fa0d32ecd17278b1507bf0715f78f68423f5501b8d076e28c','bfe0e5d8d61722cffa749cbfd53596801615289700357ea37de6d7c241ebe9e9','7dc19a78db070f5edf9c2f4290f3cfeef7e6ee0f4a2d9b7df4efa9761a2d2c9d','81432f5db5ea0635c2a03146306baa4b9cfd5052982a9ea21f4380084681b8c0','4d7a687115741c781dd7bc399f5b51edaee3564607985e729755f8dd7b1067b4','800fa83c0b3f1839a47184d0d22d922ad6421988218a256a6be5243849237119','733a44a16011297cd94d1914afdc9d8627c8620e456b197ef6d17b5547442254','4a4a5ce0c00ec62f89beaa48a55bab8d130fd4f63ad5375d4ce80332bef14ac4','1a3f3e14528fe336c6d0232f25ea859246e9f878dc12d281c0fc3195702561ab']
const native=(source:typeof sources[number],id:string,v:InteriorVersion)=>prepareBuilding(source.plans.filter(p=>p.building==='osm/way/'+id),{...source.ctx,interiorVersion:v})
const sample=(f:Interior)=>{const a=f.outline.bounds,step=.125;let total=0,hall=0,gap=0,duplicate=0;for(let y=a.bottom+step/2;y<a.top;y+=step)for(let x=a.left+step/2;x<a.right;x+=step){const q={x,y};if(!inShape(q,f.outline.shape))continue;total+=step*step;if(f.architecture){const zs=f.zones.filter(z=>zoneContains(z,q));if(!zs.length)gap+=step*step;if(zs.length>1)duplicate+=step*step;if(zs[0]?.kind==='hall')hall+=step*step}else if(!f.zones.slice(1).some(z=>zoneContains(z,q)))hall+=step*step}return {total,hall,gap,duplicate}}
const overlap=(a:{a:{x:number,y:number},b:{x:number,y:number}},b:typeof a)=>{const dx=a.b.x-a.a.x,dy=a.b.y-a.a.y,len=distance(a.a,a.b),u={x:dx/len,y:dy/len},c=(p:typeof a.a)=>(p.x-a.a.x)*u.x+(p.y-a.a.y)*u.y,cross=(p:typeof a.a)=>Math.abs((p.x-a.a.x)*u.y-(p.y-a.a.y)*u.x);if(cross(b.a)>.007||cross(b.b)>.007)return 0;return Math.min(len,Math.max(c(b.a),c(b.b)))-Math.max(0,Math.min(c(b.a),c(b.b)))}
test('Historical actual V1–9 complete native floor hashes, new V10 out-of-scope V9 exact',()=>{
 assert.equal(INTERIOR_VERSION,10);assert.equal(FACADE_INTERIOR_VERSION,9)
 for(let v=1;v<=9;v++){const rows=sources.flatMap(s=>s.ids.flatMap(id=>native(s,id,v as InteriorVersion).map(r=>[r.plan.id,r.floor??null])));assert.equal(rows.length,10);assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'),hashes[v-1],'exact V'+v)}
 for(const [source,id] of [[sources[0],'1057614986'],[sources[0],'298497551'],[sources[1],'978469681']] as const)assert.deepEqual(native(source,id,10),native(source,id,9),id+' unchanged outside V10 scope')
 console.log('ROTLINE_ARCHITECTURE_HISTORY 90 actual native snapshots exact V1–9, non-scope retail/clinic/police identical V9')
})
test('Actual native architecture: whole real shell assigned, role furniture, unique shared walls/doors, preserved windows and stairs, no inaccessible areas',()=>{
 const s=sources[0],actual=[];for(const id of ['1056616220','158670754','345087556','1057614982']){
  const old=native(s,id,9),started=performance.now(),next=native(s,id,10),duration=performance.now()-started;assert.ok(next.length)
  for(const [i,r] of next.entries()){
   const f=r.floor!,prior=old[i].floor!,p=r.plan;assert.equal(f.architecture,10,p.id+JSON.stringify(r.errors));assert.ok(prior&&logicalAccess(f).ok)
   const before=sample(prior),after=sample(f),coverage=floorCoverage(f);assert.equal(after.gap,0);assert.equal(after.duplicate,0);assert.deepEqual(coverage.pockets,[]);assert.equal(coverage.unreachable,0);assert.ok(after.hall<before.hall*.5,p.id+' purposeful smaller explicit transit')
   for(const z of f.zones){assert.ok(z.regions?.length,z.id);for(const q of f.fixtures.filter(o=>o.room===z.id&&!o.binding&&o.kind!=='steps'))assert.equal(zoneAt(f,q.stand).id,z.id,'physical fixture stand '+q.id)}
   const doors=f.walls.filter(e=>e.kind==='door'),solid=f.walls.filter(e=>e.kind==='inside'&&!e.facadeJamb)
   for(const door of doors){assert.ok(door.links&&door.links.length===2);const z=f.zones.find(q=>q.id===door.links![0])!,other=f.zones.find(q=>q.id===door.links![1])!;assert.ok(!z.open&&z.kind!=='hall');assert.ok(other.open||other.kind==='hall','no passage through another private bedroom');const sides=f.goals.filter(q=>q.id.startsWith(door.id+'/'));assert.equal(sides.length,2);assert.deepEqual(new Set(sides.map(q=>zoneAt(f,world(f.frame,q.local,f.level)).id)),new Set(door.links))}
   for(const [i,a] of solid.entries())for(const b of solid.slice(i+1))assert.ok(overlap(a.local,b.local)<.016,'no duplicate physical boundary '+a.id+' / '+b.id)
   const original=p.walls.filter(e=>e.kind==='window'),panes=(f.facade??p.walls).filter(e=>e.kind==='window');for(const pane of original){const rows=panes.filter(e=>e.id===pane.id);assert.ok(rows.length&&rows.reduce((n,e)=>n+distance(e.a,e.b),0)>=.45,'no erased literal pane '+pane.id);for(const e of rows){const a={x:e.a.x+(e.b.x-e.a.x)*.12,y:e.a.y+(e.b.y-e.a.y)*.12},b={x:e.a.x+(e.b.x-e.a.x)*.88,y:e.a.y+(e.b.y-e.a.y)*.88};assert.ok(solid.every(w=>segmentDistance2(a,b,w.a,w.b)>.005**2),'wall crosses actual window interior '+e.id)}}
   const stairs=f.fixtures.filter(v=>v.kind==='steps'),oldStairs=prior.fixtures.filter(v=>v.kind==='steps');assert.deepEqual(stairs.map(v=>[v.id,v.bounds,v.stand,v.link]),oldStairs.map(v=>[v.id,v.bounds,v.stand,v.link]))
   const entry=f.goals.find(q=>q.type==='entry'||q.type==='landing')!;assert.ok(entry);for(const q of f.goals.filter(q=>q.type==='portal'||q.type==='landing'))assert.ok(interiorPath(f,world(f.frame,entry.local,f.level),world(f.frame,q.local,f.level)),'actual portal route '+q.id)
   if(id!=='1057614982'){const bedrooms=f.zones.filter(z=>z.kind==='bedroom');assert.ok(bedrooms.length>=2);for(const z of bedrooms)assert.ok(f.fixtures.some(v=>v.room===z.id&&v.kind==='cot'));assert.ok(f.fixtures.some(v=>v.kind==='sink'&&f.zones.find(z=>z.id===v.room)?.kind==='bath'));assert.ok(f.fixtures.some(v=>v.kind==='table'&&f.zones.find(z=>z.id===v.room)?.kind==='kitchen'))}
   else{assert.ok(f.zones.filter(z=>z.kind==='office'||z.kind==='study').length>=3);assert.ok(f.fixtures.filter(v=>v.kind==='desk').length>=5);assert.ok(f.zones.some(z=>z.kind==='meeting')&&f.zones.some(z=>z.kind==='server'))}
   actual.push({id:p.id,attempt:f.attempt,oldHall:before.hall,newPassage:after.hall,area:after.total,oldFixtures:prior.fixtures.length,fixtures:f.fixtures.length,doors:doors.length,windows:original.length,retained:original.length,originalWindowMetres:original.reduce((n,e)=>n+distance(e.a,e.b),0),nativeWindowMetres:panes.reduce((n,e)=>n+distance(e.a,e.b),0),walkable:coverage.walkable,unreachable:coverage.unreachable,orphan:coverage.pockets.length,localGenerationMs:Math.round(duration)})
  }
 }
 console.log('ROTLINE_ACTUAL_ARCHITECTURE '+JSON.stringify(actual))
})
