import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,clear,visible} from '../sim.ts'
import {defaultRules} from '../survival/model.ts'
import {onMap,planAt,waterAt} from '../worldgen/scene.ts'
import {nearRoadHull} from '../worldgen/road-vehicle-state.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {crossesRoad} from '../worldgen/roads.ts'
import {inShape} from '../worldgen/shape.ts'
import {around,byId,distance,stream} from '../worldgen/spatial.ts'
import {definition} from '../inventory/catalog.ts'

const cellM=6,catalog=['fresh_15','fresh_16'].map(k=>definition(k))
assert(catalog.every(d=>d.tag==='fresh'&&d.stack>=1&&d.volumeMl>0))
const results=[]
for(const region of ['osm-47.141,9.521~map','osm-47.231,9.546~map']){
 const scene=buildScene(region),w=district(region,scene,defaultRules(region)),header=scene.map.header
 const unchanged=JSON.stringify(w),natural=scene.map.masks.filter(m=>m.id.startsWith('osm/')&&['forest','park'].includes(m.kind)).sort(byId)
 const seen=new Set(),found=new Map(),diag={examined:0,seeded:0,mask:0,road:0,water:0,solid:0,hull:0,pair:0}
 const hull=p=>nearVanHull(w,p,.35)||(w.roadVehicles??[]).some(v=>nearRoadHull(v,p,.35))
 const road=p=>scene.roads.query(around(p,.8)).some(r=>!r.tunnel&&crossesRoad(p,p,r,.65))
 const land=p=>onMap(scene,p,.35)&&!planAt(scene,p)&&!waterAt(scene,p,.35)&&clear(w,p)&&!hull(p)&&!road(p)
 for(const m of natural){
  for(let i=Math.ceil((m.bounds.left-cellM/2)/cellM);i<=(m.bounds.right-cellM/2)/cellM&&diag.examined<12000&&found.size<2;i++)
   for(let j=Math.ceil((m.bounds.bottom-cellM/2)/cellM);j<=(m.bounds.top-cellM/2)/cellM&&diag.examined<12000&&found.size<2;j++){
    const key=i+','+j;if(seen.has(key))continue;seen.add(key);diag.examined++
    const rand=stream(header.seed,'forage-cell-v1',key)
    if(rand()>=.24)continue;diag.seeded++
    const source=rand()<.5?'fresh_15':'fresh_16';if(found.has(source))continue
    const point={x:i*cellM+cellM/2,y:j*cellM+cellM/2,level:0}
    const mask=scene.obstacles.query(around(point,.01)).filter(m=>m.id.startsWith('osm/')&&['forest','park'].includes(m.kind)&&inShape(point,m.shape)).sort(byId)[0];if(!mask)continue;diag.mask++
    if(road(point)){diag.road++;continue}if(waterAt(scene,point,.35)){diag.water++;continue}
    if(!onMap(scene,point,.35)||planAt(scene,point)||!clear(w,point)){diag.solid++;continue}if(hull(point)){diag.hull++;continue}
    const stands=Array.from({length:16},(_,n)=>({x:point.x+.66*Math.cos(n*Math.PI/8),y:point.y+.66*Math.sin(n*Math.PI/8),level:0})).filter(p=>inShape(p,mask.shape)&&land(p)&&visible(w,p,point,false))
    let pair;for(const a of stands){const b=stands.find(b=>distance(a,b)>.6&&visible(w,a,b,false));if(b){pair={a,b};break}}
    if(!pair){diag.pair++;continue}
    found.set(source,{key,point,mask:mask.id,kind:mask.kind,usage:mask.usage,source,positions:pair,spawnDistance:Math.round(Math.min(...scene.map.spawn.map(p=>distance(point,p)))*100)/100})
   }
  if(found.size===2||diag.examined>=12000)break
 }
 assert.equal(JSON.stringify(w),unchanged,'read-only actual world unchanged')
 const row={region,header:{kind:header.kind,source:header.source,name:header.name},natural:natural.length,diag,found:[...found.values()]}
 console.log('ROTLINE_ACTUAL_NATURE_PREFLIGHT '+JSON.stringify(row));results.push(row)
 if(found.size===2&&header.kind==='osm')break
}
console.log('ROTLINE_NATURE_FEASIBLE '+JSON.stringify({feasible:results.some(r=>r.header.kind==='osm'&&r.found.length===2),definitions:catalog.map(d=>({id:d.id,name:d.name,volume:d.volumeMl,stack:d.stack,life:d.life})),readOnly:true}))
