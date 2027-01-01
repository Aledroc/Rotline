import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import pinned from './interior-police-pinned.json' with {type:'json'}
import {inflatePlan,type PackedPlan} from '../worldgen/plan-codec.ts'
import type {Landmark} from '../worldgen/scene.ts'
import {prepareBuilding,validationError,zoneAt} from '../interiors/layout.ts'
import {floorCoverage} from '../interiors/coverage.ts'
import {interiorPath,logicalAccess,pass} from '../interiors/navigation.ts'
import {centre,depth,enclosed,local,mid,width,world} from '../interiors/geometry.ts'
import {distance} from '../worldgen/spatial.ts'
import {profileOf} from '../inventory/profiles.ts'
import {POLICE_INTERIOR_VERSION,CLINICAL_INTERIOR_VERSION,type InteriorVersion,type Interior} from '../interiors/model.ts'
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v??null)).digest('hex')
const policeId='osm/way/978469681@0/0/0'
const totalRole=(f:Interior)=>f.zones.slice(1).reduce((n,z)=>n+width(z.bounds)*depth(z.bounds),0)
function source(file:'city'|'rural'){
 const raw=JSON.parse(gunzipSync(readFileSync(new URL('../geo/'+file+'.json.gz',import.meta.url))).toString('utf8')).base
 const places:Landmark[]=raw.places,packed:PackedPlan[]=raw.plans,hashes=pinned[file] as Record<string,Record<string,string>>
 const families=new Set(packed.filter(p=>p.id in hashes).map(p=>p.building)),groups=Map.groupBy(packed.filter(p=>families.has(p.building)).map(inflatePlan),p=>p.building)
 const context={seed:raw.header.seed,home:raw.places[0].plan,clinic:raw.places[4].plan,case:raw.case,cot:raw.cot,spawn:raw.spawn,roles:new Map<string,string>(places.filter(x=>x.plan&&x.kind).map(x=>[x.plan!,x.kind!]))}
 return {groups,context,hashes}
}
test('Native V7 only large police; 84 exact accepted historical V1–6 fingerprints and 13 unchanged other floors',()=>{
 assert.equal(POLICE_INTERIOR_VERSION,7);assert.equal(CLINICAL_INTERIOR_VERSION,6)
 let historical=0,unchanged=0
 for(const file of ['city','rural'] as const){const {groups,context,hashes}=source(file)
  for(const plans of groups.values()){
   for(let v=1;v<=6;v++)for(const r of prepareBuilding(plans,{...context,interiorVersion:v as InteriorVersion})){assert.equal(digest(r.floor),hashes[r.plan.id][v],`${r.plan.id} historical V${v}`);historical++}
   for(const r of prepareBuilding(plans,{...context,interiorVersion:7}))if(r.plan.id!==policeId){assert.equal(digest(r.floor),hashes[r.plan.id][6],r.plan.id+' native V7 unchanged');unchanged++}
  }
 }
 assert.equal(historical,84);assert.equal(unchanged,13)
})
test('Genuine Schellenberg police and real shop tenant, reachable full floor, useful compact roles and protected actual stock path',()=>{
 const {groups,context}=source('rural'),plans=groups.get('osm/way/978469681')!,old=prepareBuilding(plans,{...context,interiorVersion:6})[0].floor!,now=prepareBuilding(plans,{...context,interiorVersion:7})[0].floor!,p=plans[0]
 assert.equal(now.id,policeId);assert.equal(now.attempt,0);assert.equal(now.legacyFallback,undefined);assert.equal(now.simplified,false);assert.deepEqual(now.outline,old.outline);assert.deepEqual(now.shaftIds,old.shaftIds);assert.deepEqual(now.program,old.program);assert.equal(validationError(now),undefined)
 const a=floorCoverage(old),b=floorCoverage(now);assert.equal(a.unreachable,43.75);assert.equal(b.unreachable,0);assert.deepEqual(b.pockets,[]);assert.ok(b.reachable>a.reachable)
 assert.equal(now.zones.length-1,14);assert.equal(old.zones.length-1,11);assert.ok(now.fixtures.length>=old.fixtures.length);assert.ok(totalRole(now)>=totalRole(old));assert.ok(!now.zones.some(z=>z.kind==='utility'))
 const roles={duty:'duty',office:'desk',archive:'files',changing:'locker',dispatch:'radio',property:'locker',break:'table',bath:'sink',vault:'lockbox',waiting:'bench',counter:'till',groceries:'shelf',study:'desk'}
 const zones=now.zones.slice(1)
 for(const [i,z] of zones.entries()){
  assert.ok(enclosed(now.outline,z.bounds,.104));assert.ok(Math.max(width(z.bounds),depth(z.bounds))<=10,z.kind+' compact purpose')
  const required=roles[z.kind as keyof typeof roles];assert.ok(required&&now.fixtures.some(v=>v.room===z.id&&v.kind===required),z.kind+' actual principal fixture')
  for(const v of zones.slice(i+1)){const a=z.bounds,b=v.bounds;assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1e-6||Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)<=1e-6,'no room overlap')}
 }
 const tenant=p.uses.find(v=>v.kind==='convenience')!,police=p.uses.find(v=>v.kind==='police')!;assert.equal(tenant.ref,'osm/node/1378589876');assert.equal(police.ref,'osm/node/5381378215');assert.equal(tenant.source,'shop');assert.equal(police.source,'amenity')
 assert.equal(now.zones.filter(z=>z.ref===tenant.ref).length,1);const counter=now.zones.find(z=>z.ref===tenant.ref)!,display=now.zones.find(z=>z.kind==='groceries')!;assert.equal(counter.kind,'counter');assert.ok(display.open&&distance(centre(counter.bounds),centre(display.bounds))<=12);assert.deepEqual(now.fixtures.filter(v=>v.room===display.id).map(v=>v.kind),['shelf','basket','table']);assert.ok(now.fixtures.filter(v=>v.room===display.id).every(v=>profileOf(now,v)==='pantry'),'real tenant display stock profile, not police equipment');assert.equal(now.fixtures.filter(v=>v.kind==='till'&&(v.room===counter.id||v.room===display.id)).length,1)
 const actualDistance=(f:Interior,reference:typeof tenant)=>distance(centre(f.zones.find(z=>reference.kind==='police'?z.kind==='duty':z.ref===reference.ref)!.bounds),local(f.frame,mid(p.walls.find(v=>v.id===reference.frontage)!)))
 assert.ok(actualDistance(now,tenant)<actualDistance(old,tenant));assert.ok(actualDistance(now,police)<actualDistance(old,police));assert.ok(!now.unplaced.length)
 const vault=now.zones.find(z=>z.kind==='vault')!,wall=now.walls.find(v=>v.id===vault.door)!,lock=now.fixtures.find(v=>v.room===vault.id&&v.kind==='lockbox')!,key=now.fixtures.find(v=>v.grants===lock.key)!
 assert.equal(wall.key,lock.key);assert.ok(wall.heavy&&key.room!==vault.id&&logicalAccess(now).ok)
 for(const w of now.walls.filter(v=>v.kind==='door'||v.kind==='arch')){const a=now.goals.find(g=>g.id===w.id+'/-1'),b=now.goals.find(g=>g.id===w.id+'/1');assert.ok(a?.cart&&b?.cart&&pass(now,a.local,b.local,.45),w.id+' genuine 1.2m portal')}
 const entry=now.goals.find(v=>v.type==='entry'||v.type==='landing')!,previous=old.goals.find(v=>v.type==='entry'||v.type==='landing')!
 for(const q of a.pockets){const target=world(now.frame,q.centre,now.level);assert.equal(interiorPath(old,world(old.frame,previous.local,old.level),world(old.frame,q.centre,old.level)),undefined);assert.ok(pass(now,q.centre,q.centre)&&interiorPath(now,world(now.frame,entry.local,now.level),target));assert.equal(zoneAt(now,target).kind,q.area===39.25?'groceries':q.area===4?'study':'hall')}
 console.log('ROTLINE_ACTUAL_POLICE_V7 '+JSON.stringify({id:policeId,sourceAmenity:police.ref,sourceTenant:tenant.ref,oldCoverage:a,newCoverage:b,roleArea:[totalRole(old),totalRole(now)],rooms:[old.zones.length-1,now.zones.length-1],fixtures:[old.fixtures.length,now.fixtures.length],tenantFrontage:[actualDistance(old,tenant),actualDistance(now,tenant)],policeFrontage:[actualDistance(old,police),actualDistance(now,police)],vault:wall.id,keyFixture:key.id}))
})
