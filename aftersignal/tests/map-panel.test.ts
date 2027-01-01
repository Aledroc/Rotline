import {test} from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {nextTiles,streamState,receiveTiles} from '../worldgen/sync.ts'
import {mapHitAt,mapProjection,mapView,panMapBy,zoomMapAt} from '../cartography.ts'
import {inShape} from '../worldgen/shape.ts'
import {mapPurposeCode,mapPurposeLabel} from '../worldgen/map-purpose.ts'

test('actual whole Vaduz map: full viewport projection, warm exact and remote semantic footprint, existing route site only, pointer-centred zoom',()=>{
 const full=buildScene('osm-47.141,9.521~map'),w=district(full.map.header.id,full),id='map-player',p=w.players[id]=spawnHero(w,'mechanic',0)
 const at=w.sites[0].outside!;Object.assign(p,at)
 const packet=nextTiles(full,streamState(),p,true)!,warm=receiveTiles(undefined,packet),overview=warm.map.overview
 assert.ok(overview.purposes&&overview.siteFootprints)
 assert.equal(overview.purposes.length,overview.footprints.length)
 assert.equal(overview.siteFootprints.length,full.map.places.length)
 const byGround=full.map.plans.filter(p=>p.level===0)
 assert.deepEqual(overview.purposes,byGround.map(mapPurposeCode),'source native role codes aligned with every displayed footprint')
 const current=full.plans.get(w.sites[0].plan!)!,remote=full.plans.get(w.sites[4].plan!)!
 assert.ok(warm.plans.has(current.id)&&!warm.plans.has(remote.id),'actual hospital beyond streamed warm cells')
 const index=overview.siteFootprints[4];assert.equal(byGround[index].id,remote.id)
 assert.ok(inShape(remote.anchor,overview.footprints[index]))
 const unrelated=byGround.find((q,i)=>!warm.plans.has(q.id)&&!overview.siteFootprints!.includes(i)&&q.area>100&&mapPurposeCode(q)!=='unknown'&&inShape(q.anchor,overview.footprints[i]))!
 assert.ok(unrelated)
 for(const [W,H] of [[1280,720],[800,600],[420,720]]){
  const v=mapProjection(W,H,p,false,{zoom:1,x:0,y:0})
  assert.ok(v.usable>=W-40,'one full-width map without sidebar')
  for(const plan of [current,remote,unrelated]){
   const [x,y]=[v.X(plan.anchor.x),v.Y(plan.anchor.y)],q=v.world(x,y)!
   assert.ok(Math.hypot(q.x-plan.anchor.x,q.y-plan.anchor.y)<1e-6)
   const hit=mapHitAt(w,warm,v,x,y)
   assert.ok(hit)
   if(plan===current){assert.equal(hit.source,'native');assert.equal(hit.target,0);assert.match(hit.label,/Прачечная/)}
   else if(plan===remote){assert.equal(hit.source,'overview');assert.equal(hit.target,4);assert.match(hit.label,/Больница/)}
   else{assert.equal(hit.source,'overview');assert.equal(hit.target,undefined);assert.equal(hit.label,mapPurposeLabel(mapPurposeCode(plan)))}
  }
  assert.equal(mapHitAt(w,warm,v,0,0),undefined)
 }
 mapView.zoom=1;mapView.x=mapView.y=0
 const base=mapProjection(1280,720,p),x=base.X(current.anchor.x),y=base.Y(current.anchor.y)
 zoomMapAt(-650,1280,720,p,false,x,y)
 const zoomed=mapProjection(1280,720,p),anchor=zoomed.world(x,y)!
 assert.ok(mapView.zoom>1&&Math.hypot(anchor.x-current.anchor.x,anchor.y-current.anchor.y)<1e-6,'true pointer anchor after zoom')
 panMapBy(60,-35,1280,720,p,false)
 const shifted=mapProjection(1280,720,p)
 assert.ok(Math.abs((shifted.X(current.anchor.x)-x)-60)<1e-6&&Math.abs((shifted.Y(current.anchor.y)-y)+35)<1e-6)
 mapView.zoom=1;mapView.x=mapView.y=0
 const old={...warm,map:{...warm.map,overview:{...overview,purposes:undefined,siteFootprints:undefined}}}
 assert.match(mapHitAt(w,old,base,base.X(remote.anchor.x),base.Y(remote.anchor.y))!.label,/неизвестно/)
 const extra=Buffer.byteLength(JSON.stringify(overview))-Buffer.byteLength(JSON.stringify({...overview,purposes:undefined,siteFootprints:undefined}))
 assert.ok(extra>0)
 console.log('ROTLINE_ACTUAL_MAP_PURPOSE '+JSON.stringify({region:w.region,footprints:overview.footprints.length,oneTimeExtraBytes:extra,warm:current.id,remote:remote.id,unrelated:unrelated.id,sourceRole:mapPurposeCode(remote),actualExistingRoute:4,remoteOutsideWarm:true,unknownOldExplicit:true}))
})
