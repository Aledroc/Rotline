import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import pinned from './interior-facade-v8-pinned.json' with {type:'json'}
import {inflatePlan,type PackedPlan} from '../worldgen/plan-codec.ts'
import type {Landmark} from '../worldgen/scene.ts'
import type {Interior} from '../interiors/model.ts'
import {INTERIOR_VERSION,CONTIGUOUS_POLICE_INTERIOR_VERSION,validInteriorVersion} from '../interiors/model.ts'
import {prepareBuilding,zoneAt} from '../interiors/layout.ts'
import {physicalWindowMetrics} from './police-window-metrics.ts'
import {inRing,inShape,signedArea,axis,leftNormal,offset,segmentDistance2} from '../worldgen/shape.ts'
import {local,world,mid} from '../interiors/geometry.ts'
import {floorCoverage} from '../interiors/coverage.ts'
import {pass} from '../interiors/navigation.ts'
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v??null)).digest('hex')
// Five representative roles plus second house with a physically standable
// window strip. Counts compare original panes that remain real in both.
const selected:Record<string,[number,number,number,number]>={
 '1056616220':[18,0,18,8], '298497551':[58,13,45,56],
 '1057614986':[1,1,0,26], '1057614985':[0,0,11,18],
 '1057687814':[9,0,9,18], '345087556':[27,6,21,9]
}
function geometryOnly(f:Interior){const copy=structuredClone(f);for(const z of copy.zones)delete z.aprons;return copy}
test('Native V9 facade ownership only: 20 pinned V8 floors exact, no physical geometry, route, fixture, key or stock identity changes',()=>{
 assert.equal(INTERIOR_VERSION,9);assert.equal(CONTIGUOUS_POLICE_INTERIOR_VERSION,8);assert.ok(validInteriorVersion(8)&&validInteriorVersion(9)&&!validInteriorVersion(10))
 let historical=0,physical=0,roleCount=0;const actual=[]
 for(const file of ['city','rural'] as const){
  const raw=JSON.parse(gunzipSync(readFileSync(new URL('../geo/'+file+'.json.gz',import.meta.url))).toString('utf8')).base,places:Landmark[]=raw.places,packed:PackedPlan[]=raw.plans,hashes=pinned[file] as Record<string,string>
  const families=new Set(packed.filter(p=>p.id in hashes).map(p=>p.building)),groups=Map.groupBy(packed.filter(p=>families.has(p.building)).map(inflatePlan),p=>p.building)
  const context={seed:raw.header.seed,home:raw.places[0].plan,clinic:raw.places[4].plan,case:raw.case,cot:raw.cot,spawn:raw.spawn,roles:new Map<string,string>(places.filter(x=>x.plan&&x.kind).map(x=>[x.plan!,x.kind!]))}
  for(const plans of groups.values()){
   const prior=prepareBuilding(plans,{...context,interiorVersion:8}),next=prepareBuilding(plans,{...context,interiorVersion:9})
   assert.equal(prior.length,next.length)
   for(const [i,r] of prior.entries()){
    const old=r.floor,now=next[i].floor,p=r.plan;assert.equal(digest(old),hashes[p.id],p.id+' historical V8');historical++;assert.equal(!!old,!!now)
    if(!old||!now)continue
    assert.deepEqual(geometryOnly(now),geometryOnly(old),p.id+' exact original geometry, identity and access');physical++
    if(p.id==='osm/way/978469681@0/0/0'||old.legacyFallback||old.reference)assert.deepEqual(now,old,p.id+' scoped intact')
    for(const z of now.zones.slice(1))for(const ring of z.aprons??[]){
     assert.ok(signedArea(ring)>0);const q={x:ring.reduce((n,v)=>n+v[0],0)/ring.length,y:ring.reduce((n,v)=>n+v[1],0)/ring.length}
     assert.ok(inShape(q,now.outline.shape));assert.equal(zoneAt(now,world(now.frame,q,now.level)).id,z.id)
     if(!old.zones.find(v=>v.id===z.id)?.aprons){
      assert.ok(!now.goals.filter(g=>g.type==='entry'||g.type==='landing').some(g=>inRing(g.local,ring)),'never consume entry/landing')
      assert.ok(!now.fixtures.filter(v=>v.room!==z.id).some(v=>inRing(local(now.frame,v.stand),ring)),'never consume other physical activity')
     }
    }
    const row=selected[p.building.split('/').at(-1)!];if(file!=='city'||p.level!==0||!row)continue
    const m=physicalWindowMetrics(p,old,now),[before,after,direct,hall]=row;assert.equal(m.old.near,before);assert.equal(m.new.near,after);assert.equal(m.new.direct,direct);assert.equal(m.new.hall,hall);assert.deepEqual(m.nearBarriers,[])
    const a=floorCoverage(old),b=floorCoverage(now);assert.equal(a.walkable,b.walkable);assert.equal(a.reachable,b.reachable);assert.equal(a.unreachable,b.unreachable);assert.deepEqual(a.pockets.map(v=>[v.area,v.centre]),b.pockets.map(v=>[v.area,v.centre]))
    const reach=now.zones.flatMap(z=>z.aprons??[]),area=reach.reduce((n,r)=>n+signedArea(r),0),residual={walls:0,conservative:0}
    for(const e of now.facade??p.walls)if(e.kind==='window'){
     const a=local(now.frame,e.a),b=local(now.frame,e.b);let n=leftNormal(axis(a,b));if(!inShape(offset(mid({a,b}),n,.12),now.outline.shape))n={x:-n.x,y:-n.y}
     for(const frac of [.25,.5,.75]){const q={x:a.x+(b.x-a.x)*frac,y:a.y+(b.y-a.y)*frac},first=[.12,.35,.65,.95,1.25,1.5].map(t=>({t,zone:zoneAt(now,world(now.frame,offset(q,n,t),now.level))})).find(v=>v.zone.kind!=='hall');if(!first||first.t===.12)continue
      if(now.walls.some(w=>!w.facadeJamb&&segmentDistance2(offset(q,n,.025),offset(q,n,first.t),w.local.a,w.local.b)<.008**2))residual.walls++;else residual.conservative++
     }
    }
    if(p.building.endsWith('298497551'))assert.deepEqual(residual,{walls:12,conservative:1});if(p.building.endsWith('1057614986'))assert.deepEqual(residual,{walls:1,conservative:0})
    actual.push({id:p.id,old:m.old,next:m.new,aprons:reach.length,area,residual,walkable:a.walkable,unreachable:a.unreachable});roleCount++
   }
  }
 }
 assert.equal(historical,20);assert.equal(physical,20);assert.equal(roleCount,6)
 console.log('ROTLINE_ACTUAL_GENERAL_FACADE '+JSON.stringify({historical,physical,roleCount,actual}))
})
