import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import pinned from './interior-police-v7-pinned.json' with {type:'json'}
import {inflatePlan,type PackedPlan} from '../worldgen/plan-codec.ts'
import type {Landmark} from '../worldgen/scene.ts'
import {prepareBuilding,validationError,zoneAt} from '../interiors/layout.ts'
import {commonsMetrics} from './police-commons-metrics.ts'
import {physicalWindowMetrics} from './police-window-metrics.ts'
import {floorCoverage} from '../interiors/coverage.ts'
import {interiorPath,logicalAccess,pass} from '../interiors/navigation.ts'
import {centre,depth,enclosed,local,mid,width,world} from '../interiors/geometry.ts'
import {zoneContains} from '../interiors/facade-aprons.ts'
import {distance} from '../worldgen/spatial.ts'
import {inShape,signedArea,segmentDistance2} from '../worldgen/shape.ts'
import {profileOf} from '../inventory/profiles.ts'
import {CONTIGUOUS_POLICE_INTERIOR_VERSION,POLICE_INTERIOR_VERSION} from '../interiors/model.ts'
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v??null)).digest('hex'),policeId='osm/way/978469681@0/0/0'
function source(file:'city'|'rural'){
 const raw=JSON.parse(gunzipSync(readFileSync(new URL('../geo/'+file+'.json.gz',import.meta.url))).toString('utf8')).base,places:Landmark[]=raw.places,packed:PackedPlan[]=raw.plans,hashes=pinned[file] as Record<string,string>
 const families=new Set(packed.filter(p=>p.id in hashes).map(p=>p.building)),groups=Map.groupBy(packed.filter(p=>families.has(p.building)).map(inflatePlan),p=>p.building)
 const context={seed:raw.header.seed,home:raw.places[0].plan,clinic:raw.places[4].plan,case:raw.case,cot:raw.cot,spawn:raw.spawn,roles:new Map<string,string>(places.filter(x=>x.plan&&x.kind).map(x=>[x.plan!,x.kind!]))}
 return {groups,context,hashes}
}
test('Native V8 only large police: all 14 V7 historical fingerprints remain exact, 13 unchanged other V8 plans',()=>{
 assert.equal(CONTIGUOUS_POLICE_INTERIOR_VERSION,8);assert.equal(POLICE_INTERIOR_VERSION,7);let prior=0,unchanged=0
 for(const file of ['city','rural'] as const){const {groups,context,hashes}=source(file);for(const plans of groups.values()){
  for(const r of prepareBuilding(plans,{...context,interiorVersion:7})){assert.equal(digest(r.floor),hashes[r.plan.id],r.plan.id+' V7 save exact');prior++}
  for(const r of prepareBuilding(plans,{...context,interiorVersion:8}))if(r.plan.id!==policeId){assert.equal(digest(r.floor),hashes[r.plan.id],r.plan.id+' untouched V8');unchanged++}
 }}assert.equal(prior,14);assert.equal(unchanged,13)
})
test('Genuine V8 Schellenberg contiguous purpose banks, reasonable residual, actual facade bands and true shared access',()=>{
 const {groups,context}=source('rural'),plans=groups.get('osm/way/978469681')!,p=plans[0],old=prepareBuilding(plans,{...context,interiorVersion:7})[0].floor!,now=prepareBuilding(plans,{...context,interiorVersion:8})[0].floor!
 assert.equal(now.id,policeId);assert.equal(now.legacyFallback,undefined);assert.equal(now.simplified,false);assert.equal(now.attempt,7);assert.deepEqual(now.outline,old.outline);assert.deepEqual(now.program,old.program);assert.deepEqual(now.shaftIds,old.shaftIds);assert.equal(validationError(now),undefined)
 const a=commonsMetrics(old),b=commonsMetrics(now),oldCoverage=floorCoverage(old),newCoverage=floorCoverage(now);assert.equal(oldCoverage.unreachable,0);assert.equal(newCoverage.unreachable,0);assert.deepEqual(newCoverage.pockets,[]);assert.ok(b.hallArea<a.hallArea*.68&&b.wideCore<a.wideCore*.35&&b.veryWideCore<a.veryWideCore*.25);assert.equal(b.islands,0);assert.ok(b.sharedRooms>=15&&b.sharedRooms/b.closed>.8);assert.ok(b.maxHalfWidth<a.maxHalfWidth)
 const area=(f:typeof now)=>f.zones.slice(1).reduce((n,z)=>n+width(z.bounds)*depth(z.bounds),0),roles=now.zones.slice(1);assert.ok(area(now)>area(old)+170);assert.ok(!roles.some(z=>z.kind==='utility'));assert.ok(roles.some(z=>z.kind==='briefing')&&roles.some(z=>z.kind==='interview')&&roles.some(z=>z.kind==='staff'&&z.open))
 const required={duty:'duty',office:'desk',archive:'files',changing:'locker',dispatch:'radio',property:'locker',break:'table',bath:'sink',vault:'lockbox',waiting:'bench',counter:'till',groceries:'shelf',study:'desk',interview:'table',briefing:'table',intake:'desk',staff:'locker',records:'desk',evidence:'locker',service:'maintenance',server:'fuse',stock:'shelf'}
 for(const [i,z] of roles.entries()){assert.ok(enclosed(now.outline,z.bounds,.104));assert.ok(Math.max(width(z.bounds),depth(z.bounds))<=10);const need=required[z.kind as keyof typeof required];assert.ok(need&&now.fixtures.some(v=>v.room===z.id&&v.kind===need),z.kind+' actual principal fixture');for(const v of roles.slice(i+1)){const a=z.bounds,b=v.bounds;assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1e-6||Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)<=1e-6)}}
 const innerWalls=now.walls.filter(w=>w.kind==='inside'&&!w.facadeJamb)
 for(const [i,w] of innerWalls.entries())for(const q of innerWalls.slice(i+1)){
  const a=w.local.a,b=w.local.b,c=q.local.a,d=q.local.b,h=Math.abs(a.y-b.y)<1e-5&&Math.abs(c.y-d.y)<1e-5&&Math.abs(a.y-c.y)<1e-5,v=Math.abs(a.x-b.x)<1e-5&&Math.abs(c.x-d.x)<1e-5&&Math.abs(a.x-c.x)<1e-5
  if(h)assert.ok(Math.min(Math.max(a.x,b.x),Math.max(c.x,d.x))-Math.max(Math.min(a.x,b.x),Math.min(c.x,d.x))<.026,'one shared horizontal seam')
  if(v)assert.ok(Math.min(Math.max(a.y,b.y),Math.max(c.y,d.y))-Math.max(Math.min(a.y,b.y),Math.min(c.y,d.y))<.026,'one shared vertical seam')
 }
 for(const w of innerWalls)for(const e of now.facade??p.walls)if(e.kind==='window'||e.kind==='door'||e.kind==='arch')assert.ok(segmentDistance2(w.a,w.b,e.a,e.b)>=.145**2-1e-8,'no doorway/window overlap')
 let apronArea=0,apronCount=0
 for(const z of roles)for(const r of z.aprons??[]){const c={x:r.reduce((n,v)=>n+v[0],0)/r.length,y:r.reduce((n,v)=>n+v[1],0)/r.length};apronArea+=signedArea(r);apronCount++;assert.ok(signedArea(r)>0&&inShape(c,now.outline.shape));assert.ok(zoneContains(z,c));assert.equal(zoneAt(now,world(now.frame,c,now.level)).id,z.id);assert.ok(!roles.some(v=>v!==z&&zoneContains(v,c)),'no overlapping actual facade apron');const sides=r.map((v,i)=>distance({x:v[0],y:v[1]},{x:r[(i+1)%r.length][0],y:r[(i+1)%r.length][1]}));assert.ok(Math.min(Math.max(sides[0],sides[2]),Math.max(sides[1],sides[3]))<=1.051,'narrow actual apron')}
 assert.ok(apronCount>=10&&apronArea>30&&apronArea<45)
 const shop=p.uses.find(v=>v.kind==='convenience')!,police=p.uses.find(v=>v.kind==='police')!,counter=roles.find(z=>z.ref===shop.ref)!,display=roles.find(z=>z.kind==='groceries')!,intake=roles.find(z=>z.kind==='intake')!
 assert.equal(counter.kind,'counter');assert.ok(display.open&&intake.open);assert.ok(distance(centre(counter.bounds),centre(display.bounds))<=12);assert.ok(distance(centre(intake.bounds),local(now.frame,mid(p.walls.find(v=>v.id===police.frontage)!)))<8);assert.equal(now.fixtures.filter(v=>v.kind==='till'&&(v.room===counter.id||v.room===display.id)).length,1);assert.ok(now.fixtures.filter(v=>v.room===display.id).every(v=>profileOf(now,v)==='pantry'))
 const vault=roles.find(z=>z.kind==='vault')!,wall=now.walls.find(v=>v.id===vault.door)!,lock=now.fixtures.find(v=>v.room===vault.id&&v.kind==='lockbox')!,key=now.fixtures.find(v=>v.grants===lock.key)!;assert.ok(wall.key===lock.key&&wall.heavy&&key.room!==vault.id&&logicalAccess(now).ok&&!now.unplaced.length)
 for(const w of now.walls.filter(v=>v.kind==='door'||v.kind==='arch')){const a=now.goals.find(g=>g.id===w.id+'/-1'),b=now.goals.find(g=>g.id===w.id+'/1');assert.ok(a?.cart&&b?.cart&&pass(now,a.local,b.local,.45),w.id+' true public portal')}
 const windows=physicalWindowMetrics(p,old,now);assert.equal(windows.comparable,64);assert.deepEqual(windows.old,{direct:0,near:32,hall:32});assert.deepEqual(windows.new,{direct:55,near:0,hall:9});assert.equal(windows.skipped.length,20);assert.equal(windows.panes,27);assert.deepEqual(windows.effective,{direct:69,near:0,hall:12});assert.equal(windows.hallReachable.length,12);assert.deepEqual(windows.nearBarriers,[]);
 const entry=now.goals.find(g=>g.type==='entry')!
 for(const [q,kind] of [[{x:13.25,y:34},'waiting'],[{x:33.125,y:22.625},'staff'],[{x:17.75,y:15.5},'briefing'],[{x:7.25,y:18.5},'intake']] as const){assert.equal(zoneAt(old,world(old.frame,q,old.level)).kind,'hall');assert.ok(pass(old,q,q)&&pass(now,q,q));const goal=world(now.frame,q,now.level);assert.equal(zoneAt(now,goal).kind,kind);assert.ok(interiorPath(now,world(now.frame,entry.local,now.level),goal),'native physical route into new role')}
 console.log('ROTLINE_ACTUAL_POLICE_V8 '+JSON.stringify({id:policeId,old:{hall:a.hallArea,wide:a.wideCore,veryWide:a.veryWideCore,moat:a.moat,shared:a.sharedRooms,closed:a.closed,islands:a.islands,area:area(old),coverage:oldCoverage},new:{hall:b.hallArea,wide:b.wideCore,veryWide:b.veryWideCore,moat:b.moat,shared:b.sharedRooms,closed:b.closed,islands:b.islands,area:area(now),coverage:newCoverage,apronArea,apronCount},actualIntake:intake.id,actualTenant:shop.ref,actualKeyFixture:key.id,actualVault:wall.id,windows:{original:windows.originalCount,comparable:windows.comparable,old:windows.old,new:windows.new,nonGlassExcluded:windows.skipped.length,effective:windows.effective,hallReachable:windows.hallReachable.length}}))
})
