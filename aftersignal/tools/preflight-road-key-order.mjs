import assert from 'node:assert/strict'
import {district,clear} from '../sim.ts'
import {defaultRules} from '../survival/model.ts'
import {buildScene} from '../worldgen/loader.ts'
import {residentAt,residentStations} from '../community/resident.ts'
import {convoyRoute} from '../community/convoy.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadStockDraw,roadStockBucket} from '../worldgen/road-stock.ts'
import {distance,stream} from '../worldgen/spatial.ts'
import {planAt,traversable} from '../worldgen/scene.ts'
import {floorOf} from '../interiors/layout.ts'
import {findRoute,metres} from '../worldgen/route.ts'
import {verify} from '../inventory/ledger.ts'
// Read-only actual existing bundled maps, no generated replacements or
// modified doors/geometry, no fake resident, no external map endpoint.
const records=[]
for(const key of ['osm-47.141,9.521~map','osm-47.231,9.546~map']){
 const scene=buildScene(key),w=district(key,scene,defaultRules(key)),s=w.store,r=residentAt(w),site=w.sites[2],plan=scene.plans.get(site.plan??''),floor=plan&&floorOf(scene,plan),fleet=w.roadVehicles??[],ordinary=fleet.filter(v=>v.id!==w.campaign.convoy?.vehicle),starter=ordinary.find(v=>v.id.endsWith('/1'))??ordinary[0],choices=ordinary.filter(v=>v!==starter&&Math.floor(stream(w.geo.seed,'road-key-access',v.id)()*100)>=70).map(v=>({v,door:roadDoorPoint(v,0),draw:Math.floor(stream(w.geo.seed,'road-key-access',v.id)()*100),condition:roadStockBucket(roadStockDraw(w.geo.seed,v.id))})).sort((a,b)=>distance(a.door,site.outside??site)-distance(b.door,site.outside??site))
 assert.ok(scene.map.header.kind==='osm'&&!scene.map.header.testFixture&&verify(s));const before=JSON.stringify(w);const record={key,workshop:{plan:site.plan,kind:site.kind,outside:site.outside},fixtures:floor?.fixtures.map(f=>f.kind),resident:r?{home:r.home,x:r.x,y:r.y,station:r.station,phase:r.phase}:null,stations:residentStations(w)?Object.keys(residentStations(w)):[],choices:choices.map(a=>({id:a.v.id,draw:a.draw,condition:a.condition,distance:distance(a.door,site.outside??site)})),routes:[]}
 if(r&&site.outside&&floor&&plan){
  const talks=[.85,1.05,1.25].flatMap(d=>Array.from({length:16},(_,i)=>({x:r.x+d*Math.cos(i*Math.PI/8),y:r.y+d*Math.sin(i*Math.PI/8),level:r.level}))).filter(p=>planAt(scene,p)?.id===r.home&&clear(w,p)&&traversable(scene,w,p,r,'hand'))
  const inner=talks.slice(0,2).map(p=>({p,route:findRoute(scene,w,{...site.outside,level:0},p,'unlocked',.50,4500)})).find(q=>q.route&&q.route.length<=64&&q.route.slice(1).every((p,i)=>traversable(scene,w,q.route[i],p,'unlocked')))
  record.inner=inner?{p:inner.p,metres:metres(inner.route),points:inner.route}:null
  if(inner)for(const a of choices.slice(0,2)){const physical=convoyRoute(w,a.door,{...site.outside,level:0});record.routes.push({v:a.v.id,draw:a.draw,door:a.door,metres:physical?metres(physical):null,points:physical??null});if(physical)break}
 }
 assert.equal(JSON.stringify(w),before,'preflight never mutates the actual world');records.push(record)
}
console.log('ROTLINE_REAL_ROAD_KEY_FEASIBILITY '+JSON.stringify({records,feasible:records.some(r=>r.resident&&r.inner&&r.routes.some(x=>x.metres!==null))}))
