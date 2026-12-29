import test from 'node:test'
import assert from 'node:assert/strict'
import {locationKey,nearestLand} from '../earth.ts'
import {origin,projector,reproject,geodesic} from '../worldgen/geo.ts'
import {cellId,cells,interest,stream,worldBounds,expand,distance} from '../worldgen/spatial.ts'
import {inShape,rect,surface,clearance,orientedBox,covers,type Shape} from '../worldgen/shape.ts'
import {resolveSolids,sharedWalls,overlap,triangles,type Feature} from '../worldgen/solids.ts'

function feature(id:string,shape:Shape,options:Partial<Feature>={}):Feature{
 return {id,polygons:[shape],kind:'house',level:0,end:1,priority:1,...options}
}
test('GEO-01 • полигоны, порядок, общая сторона и высотный слой',()=>{
 const a=feature('A',rect(10,6,20,12)),b=feature('B',rect(25,6,14,12))
 const c=feature('C',b.polygons[0],{level:1,end:2})
 const plan=resolveSolids([c,b,a])
 assert.deepEqual(plan,resolveSolids([a,b,c]))
 assert.deepEqual(plan.solids.map(s=>s.area),[240,144,168])
 assert.equal(plan.diagnostics[0].area,24)
 assert.equal(overlap(plan.solids[0].shape,plan.solids[1].shape),0)
 assert.equal(sharedWalls(plan.solids).filter(w=>w.owners.length===2).length,1)
})
test('GEO-02 • неполная общая стена, вогнутая секция, двор и диагональ',()=>{
 const court=rect(4,4,4,4)[0]
 const shape:Shape=[[[0,0],[12,0],[12,8],[9,8],[9,12],[0,12]],court]
 const {solids,diagnostics}=resolveSolids([feature('A',shape),feature('B',[[[12,2],[18,4],[12,6]]])])
 assert.equal(solids.length,2)
 const lot=solids[0]
 assert.equal(lot.area,116)
 assert.equal(inShape({x:4,y:4},lot.shape),false)
 assert.ok(clearance(lot.anchor,lot.shape)>1)
 assert.equal(inShape({x:10,y:11},lot.shape),false)
 const common=sharedWalls(solids).filter(w=>w.owners.length===2)
 assert.equal(common.length,1)
 assert.deepEqual([common[0].a,common[0].b],[{x:12,y:2},{x:12,y:6}])
 assert.equal(sharedWalls(solids).filter(w=>w.court).length,4)
 assert.ok(!covers(lot.shape,rect(4,4,6,6)))
 assert.ok(covers(lot.shape,orientedBox({x:8,y:4},{x:0,y:1},2,.6),.32))
 const faces=triangles(lot.shape)
 assert.ok(faces.every(([a,b,c])=>inShape({x:(a.x+b.x+c.x)/3,y:(a.y+b.y+c.y)/3},lot.shape)))
 assert.equal(diagnostics.length,0)
})
test('GEO-02 • компоненты, дубликат, части здания и диагностика',()=>{
 const a=feature('A',rect(10,10,20,20),{end:2})
 const b=feature('B',rect(10.2,10,20,20),{priority:0})
 const part=feature('roof',rect(10,10,12,12),{part:true,parent:'A',level:1,end:2})
 const annex=feature('pair',rect(-5,-5,2,2),{polygons:[rect(-5,-5,2,2),rect(-25,-5,6,5)]})
 const bad=feature('bad',[[[1,2],[2,2],[1,2]]])
 const all=resolveSolids([a,b,part,annex,bad])
 assert.equal(all.solids.length,4)
 assert.deepEqual(all.solids.filter(s=>s.level===1).map(s=>[s.building,s.sourceRefs]),[['A',['A','roof']]])
 assert.deepEqual(all.solids.find(s=>s.level===0&&s.building==='A')!.sourceRefs,['A','B'])
 assert.equal(all.solids.filter(s=>s.level===1).reduce((n,s)=>n+surface(s.shape),0),400)
 assert.ok(all.diagnostics.some(d=>d.id==='bad'))
 assert.ok(all.solids.some(s=>!s.usable))
 assert.throws(()=>resolveSolids([a,a]),/Повторный/)
})
test('GEO-06 • WGS84 через антимеридиан и у полюсов с погрешностью не более сантиметра',()=>{
 const a={lat:67,lon:179.99},b={lat:67,lon:-179.99}
 const q=projector(a).project(b)
 assert.ok(q.x>origin.x+870&&q.x<origin.x+875)
 assert.equal(locationKey(67,180),locationKey(67,-180))
 assert.ok(locationKey(67,179.99)&&locationKey(67,-179.99))
 for(const centre of [a,{lat:90,lon:-44},{lat:-90,lon:20},{lat:-89.98,lon:179.99}]){
  const {project,unproject}=projector(centre)
  for(const p of [{x:13,y:14},{x:1024,y:1024},{x:1920,y:1094}]){
   const dest=unproject(p)
   assert.ok(distance(project(dest),p)<.011)
   assert.ok(Math.abs(distance(origin,p)-geodesic(centre,dest))<.001)
  }
 }
 assert.equal(locationKey(-90,120),'-90,0')
 assert.equal(locationKey(90,0),'')
 assert.equal(locationKey(NaN,0),'')
 assert.equal(locationKey(0,0),'')
 const suggestion=nearestLand(0,0)!
 assert.ok(suggestion.km>0&&suggestion.km<1000)
 assert.equal(locationKey(...suggestion.key.split(',').map(Number) as [number,number]),suggestion.key)
 assert.throws(()=>projector({lat:91,lon:0}))
 const [r]=reproject([{...origin,angle:0,vx:3,vy:4}],a,b)
 assert.ok(Math.abs(Math.hypot(r.vx,r.vy)-5)<1e-8)
 assert.ok(distance(r,projector(b).project(a))<.01)
})
test('GEO-07 • границы ячеек, один владелец, объединение интересов и расширение',()=>{
 assert.equal(cellId({x:-.01,y:-64}),'-1,-1')
 assert.deepEqual(cells({left:-64,right:0,bottom:0,top:64}),['-1,0'])
 const [lot]=resolveSolids([feature('large',rect(64,64,100,100))]).solids
 assert.equal(lot.cells.length,4)
 assert.equal(lot.ownerCell,'1,1')
 const p={x:1024,y:1024}
 const union=interest([p,p])
 assert.equal(union.active.size,25)
 assert.equal(union.warm.size,81)
 assert.ok(interest([{...p,vx:28,vy:0,driving:true}]).warm.size>81)
 assert.equal(expand(worldBounds,'west').left,-512)
})
test('GEN-02 • независимость потока от дополнительных обращений декора',()=>{
 const a=stream('seed','look','roof'),b=stream('seed','loot','shelf'),c=stream('seed','loot','shelf')
 for(let j=0;j<100;j++){a();assert.equal(b(),c())}
 assert.notEqual(a(),b())
})

import {attachFunctions} from '../worldgen/roles.ts'
import {checkAccess,roadNetwork,type Road} from '../worldgen/roads.ts'
import {classify,extractLayer,stitch,type Node,type Way,type Relation} from '../worldgen/osm.ts'
import {readSnapshot,source} from '../tools/osm-source.mjs'

test('GEO-03 • территория больницы, точка и три корпуса дают одно учреждение',()=>{
 const buildings=resolveSolids([feature('main',rect(0,0,24,16),{kind:'hospital'}),
  feature('laundry',rect(25,0,12,10)),feature('garage',rect(45,0,18,16),{kind:'garage'})]).solids
 const layer={roads:[],masks:[],entrances:[{...buildings[0].anchor,x:12,y:0,id:'door',level:0,access:'main'}],
  pois:[{x:0,y:0,kind:'hospital',id:'node',level:0,active:true,source:'healthcare'},
   {x:20,y:0,id:'grounds',kind:'hospital',level:0,active:true,area:rect(20,0,80,40),source:'amenity'}]}
 const a=attachFunctions(buildings,layer)
 assert.deepEqual(a,attachFunctions([...buildings].reverse(),{...layer,pois:[...layer.pois].reverse()}))
 assert.equal(a.campuses.length,1)
 assert.equal(a.campuses[0].sources.length,2)
 assert.equal(a.campuses[0].buildings.length,3)
 assert.deepEqual(Object.values(a.uses).flat().map(x=>x.kind).sort(),['diagnostics','garage','hospital'])
 assert.equal(classify({building:'church',shop:'supermarket'}).kind,'supermarket')
 assert.equal(classify({'disused:amenity':'police'}).active,false)
})

function lane(id:string,x:number,y:number,u:number,v:number,extra:Partial<Road>={}):Road{
 return {id,way:id,a:{x,y,node:x+','+y},b:{x:u,y:v,node:u+','+v},width:6,level:0,kind:'road',
  surface:'asphalt',bridge:false,tunnel:false,link:false,oneway:0,foot:true,vehicle:true,clearance:10,...extra}
}
test('GEO-04 • уровень POI, разные арендаторы, отказ при отделении дорогой и без места',()=>{
 const plan=resolveSolids([feature('station',rect(1,1,16,16),{end:2,kind:'apartments'})])
 const p={x:1,y:1,level:0,source:'amenity',active:true,kind:'police',id:'duty'}
 const roles=attachFunctions(plan.solids,{roads:[lane('highway',15,-15,15,15)],masks:[],entrances:[],
  pois:[p,{...p,x:-4,id:'shop',kind:'shop'},{...p,x:20,id:'wrong-side'},{...p,level:3,id:'wrong-level'}]})
 assert.deepEqual(roles.uses[plan.solids[0].id].map(r=>r.kind),['police','shop'])
 assert.deepEqual(roles.uses[plan.solids[1].id].map(r=>r.kind),['apartments'])
 assert.deepEqual(roles.unplaced.map(u=>u.id),['wrong-level','wrong-side'])
})
test('GEO-05 • переходы с эстакады только по съезду, объезд и габариты тоннеля',()=>{
 const high={level:1,bridge:true}
 const ways=[lane('a',-10,0,0,0,high),lane('b',0,0,10,0,high),lane('c',0,-10,0,0),lane('d',0,0,0,10)]
 const start='-10,0@1',end='0,-10@0',car={mode:'car' as const}
 assert.equal(roadNetwork(ways).route(start,end,car),undefined)
 const ramp=lane('ramp',-10,0,0,-10,{link:true})
 const detour=lane('detour',10,0,0,10,{link:true,tunnel:true,clearance:2.5})
 const net=roadNetwork([...ways,ramp,detour])
 assert.deepEqual(net.route(start,end,car)?.lanes,['ramp'])
 const closed=new Set(['ramp'])
 assert.deepEqual(net.route(start,end,{...car,closed})?.lanes,['a','b','detour','d','c'])
 assert.equal(net.route(start,end,{...car,closed,height:2.6}),undefined)
})
test('GEN-03 • ключ за собственной дверью, обход, шум и обесточенный вход',()=>{
 const locked={a:'outside',b:'ward',lock:'police/0',width:.9}
 const plan={start:'outside',targets:['ward'],links:[locked],keys:{ward:['police/0'],outside:['police/1']}}
 assert.deepEqual(checkAccess(plan).missing,['ward'])
 assert.equal(checkAccess({...plan,links:[{...locked,alternative:'noise'}]}).ok,true)
 assert.equal(checkAccess({...plan,keys:{outside:['police/0']}}).ok,true)
 assert.equal(checkAccess({...plan,links:[{...locked,alternative:'noise',unpowered:false}]}).ok,false)
 assert.equal(checkAccess({...plan,links:[{...locked,alternative:'noise',width:.8}]},'cart').ok,false)
})
test('PBF • пути в обоих направлениях, двор, классы дорог, приватность и неполные данные',async()=>{
 const centre={lat:47,lon:9}
 const {unproject}=projector(centre)
 const nodes=new Map<number,Node>()
 const pts=[[0,0],[30,0],[30,20],[0,20],[4,4],[12,4],[12,12],[4,12],[0,10],[100,10]]
 for(const [id,[x,y]] of pts.entries())nodes.set(id,{id,...unproject({x:1024+x,y:1024+y}),type:'node',tags:{}})
 nodes.get(0)!.tags={amenity:'pharmacy',phone:'private',name:'private'}
 const way=(id:number,refs:number[],tags:Record<string,string>={}):Way=>({id,refs,tags,type:'way'})
 const outer=[way(0,[0,1,2]),way(1,[0,3,2])]
 const ways=new Map([ ...outer,way(2,[4,5,6,7,4]),way(3,[8,9],{highway:'service',width:'4.75',bridge:'yes'}),
  way(4,[8,10,9,8],{building:'yes'})].map(w=>[w.id,w]))
 const rel:Relation={id:0,type:'relation',tags:{type:'multipolygon',building:'yes','building:levels':'3'},
  members:[0,1,2].map(id=>({id,type:'way',role:id===2?'inner':'outer'}))}
 assert.throws(()=>stitch([outer[0]]),/Незамкнутая/)
 const out=extractLayer({nodes,ways,relations:[rel]},centre)
 const reversed=extractLayer({nodes,ways:new Map([...ways].reverse()),relations:[{...rel,members:[...rel.members].reverse()}]},centre)
 assert.deepEqual(out,reversed)
 assert.equal(out.pois[0].id,'osm/node/0')
 assert.equal(out.features[0].id,'osm/relation/0')
 assert.equal(out.features[0].end,3)
 assert.equal(surface(out.features[0].polygons[0]),536)
 assert.equal(out.roads[0].width,4.75)
 assert.equal(out.roads[0].level,1)
 assert.ok(out.diagnostics.find(d=>d.id==='osm/way/4'))
 assert.ok(!JSON.stringify(out).includes('private'))
 await assert.rejects(readSnapshot([source,{...source,date:'2026-12-27'}]),/согласованные/)
 await assert.rejects(readSnapshot([{...source,file:'lots.json'}]),/Контрольная сумма/)
})

import {createScene,type DistrictMap,type Position} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {visible,fresh} from '../sim.ts'
test('GEO-05 • физический переход, ограничитель моста, разделение слоёв и движение под мостом',()=>{
 const bridge={level:1,bridge:true}
 const ways=[lane('r1',0,50,10,50),lane('up',10,50,20,50,bridge),lane('down',20,50,30,50,bridge),
  lane('r2',30,50,40,50),lane('under1',20,40,20,50),lane('under2',20,50,20,60)]
 const scene=createScene({plans:[],roads:ways,masks:[],header:{bounds:worldBounds}} as unknown as DistrictMap)
 const w=fresh()
 const walk=(p:Position,dx:number,dy:number)=>{
  const q={x:p.x+dx,y:p.y+dy}
  const track=nextSurface(scene,w,p,q)
  if(track!==null)Object.assign(p,q,{track})
  return track
 }
 const a:Position={x:9,y:50},b:Position={x:20,y:40}
 for(let i=0;i<22;i++)walk(a,.5,0)
 for(let i=0;i<20;i++)walk(b,0,.5)
 assert.equal(a.x,b.x);assert.equal(a.y,b.y)
 assert.equal(a.track?.deck,1)
 assert.equal(b.track,undefined)
 assert.equal(visible(w,a,b,false),false)
 assert.equal(visible(w,b,a,true),false)
 const edge:Position={...a}
 for(let i=0;i<10;i++)walk(edge,0,.5)
 assert.ok(edge.y<53&&edge.track)
 assert.equal(walk(edge,0,.5),null)
 for(let i=0;i<22;i++)walk(a,.5,0)
 assert.equal(a.track,undefined)
 assert.equal(a.x,31)
 const one=roadNetwork([lane('direct',2,3,102,3,{oneway:1})])
 const start={x:20,y:4},finish={x:56,y:2}
 assert.equal(one.betweenPoints(start,finish,{mode:'car'})?.distance,36)
 assert.equal(one.betweenPoints(finish,start,{mode:'car'}),undefined)
 assert.equal(one.betweenPoints(finish,start,{mode:'foot'})?.distance,36)
})
