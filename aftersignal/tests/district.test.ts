import test from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import {migrate,restore} from '../persistence.ts'
import {hero,cfg,district,spawnHero,action,tick,interaction,visible,canGive,caseSpot,bed,locker} from '../sim.ts'
import {OSM,worldCode} from '../worldgen/catalog.ts'
import {buildScene} from '../worldgen/loader.ts'
import {generate} from '../worldgen/generate.ts'
import {syntheticLayer} from '../worldgen/terrain.ts'
import {nearbyDoor,planAt,pointOf,traversable,carFits,isOpen,doorwayFree} from '../worldgen/scene.ts'
import {receiveTiles,nextTiles,streamState,confirmTiles,canAdvance} from '../worldgen/sync.ts'
import {findRoute} from '../worldgen/route.ts'
import {outlinePath,rect,offset} from '../worldgen/shape.ts'
import {distance,stream} from '../worldgen/spatial.ts'
import {coordinates,findPlaces} from '../worldgen/places.ts'

const key=OSM[0].map.id
const idle={x:0,y:0,run:false,slow:false}
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')

test('Совместимость v7 → v8 → v9 и повторная загрузка на отдельной копии',()=>{
 const old=district('osm-47.141,9.521')
 old.version=7
 old.players.p=hero('medic')
 Object.assign(old.players.p,{x:902,y:916,water:42})
 Object.assign(old.campaign,{reserve:true,supplies:1})
 old.players.p.bag.signal_01=1
 old.sites[0].open=old.sites[0].empty=true
 const original=JSON.stringify(old)
 const v8=migrate(JSON.parse(original),8)
 assert.equal(v8.version,8)
 assert.equal('reserve' in v8.campaign,false)
 assert.equal(v8.campaign.reserveUsed,false)
 const v9=restore(v8,old.region)
 assert.equal(JSON.stringify(old),original)
 assert.deepEqual(v9.sites,old.sites)
 assert.equal(v9.version,cfg.version)
 assert.deepEqual(v9.players.p.bag,old.players.p.bag)
 assert.equal(v9.players.p.x,902)
 assert.equal(v9.players.p.water,42)
 assert.equal(v9.campaign.supplies,1)
 assert.equal(v9.geo,undefined)
 assert.deepEqual(restore(JSON.parse(JSON.stringify(v9)),old.region),v9)
 assert.throws(()=>restore(v9,''))
 assert.throws(()=>migrate({...v9,version:cfg.version+1}))
})

test('Поиск и общедоступный код местности разделяют режимы и не содержат координат',()=>{
 assert.deepEqual(coordinates('-90, 180'),[180,-90])
 for(const str of ['91,5','45,181','0,0,9','',',','NaN,0'])assert.equal(coordinates(str),undefined)
 assert.deepEqual(findPlaces('Казань')[0].point,[49.12,55.79])
 assert.deepEqual(findPlaces('Vaduz')[0].point,[OSM[0].map.lon,OSM[0].map.lat])
 const codes=OSM.flatMap(r=>[r.map.id,r.fill.id]).map(worldCode)
 assert.equal(new Set(codes).size,4)
 assert.ok(codes.every(code=>/^R\d+-[A-Z0-9]{7}-[A-Z0-9]{7}$/.test(code)))
})

test('GEO-02 • реальная заливка пола и обрезка крыши сохраняют вырез двора',()=>{
 const c=createCanvas(90,90).getContext('2d')
 const shape=[rect(45,45,80,80)[0],rect(45,45,40,40)[0]]
 const draw=()=>outlinePath(c as unknown as CanvasRenderingContext2D,shape,(x,y)=>[x,y])
 draw();c.fillStyle='#ff0000';c.fill('evenodd')
 const pixel=(x:number,y:number)=>[...c.getImageData(x,y,1,1).data]
 assert.equal(pixel(45,45)[3],0)
 assert.equal(pixel(16,16)[0],255)
 draw();c.clip('evenodd');c.fillStyle='#00ff00';c.fillRect(0,0,90,90)
 assert.equal(pixel(16,16)[1],255)
 assert.equal(pixel(45,45)[3],0)
})

for(const area of OSM)for(const mode of ['map','fill'] as const){
 const header=area[mode]
 test('Район • '+header.name+' · '+mode+' · входы, маршруты, 4 старта, сохранение',()=>{
  const scene=buildScene(header.id,true)
  const {map}=scene
  assert.deepEqual(map.header,header)
  assert.equal(map.overview.footprints.length,header.count)
  assert.ok(map.roads.length&&map.plans.length>=header.count)
  assert.equal(map.plans.filter(p=>p.synthetic&&!p.level).length,header.modeled)
  assert.equal(header.modeled>0,mode==='fill')
  const w=district(header.id,scene)
  for(const [i,spawn] of map.spawn.entries()){
   const p=w.players['p'+i]=spawnHero(w,i%2?'medic':'mechanic',i)
   assert.equal(distance(spawn,p),0)
   assert.equal(planAt(scene,p)?.id,w.sites[0].plan)
   if(i<2)assert.equal(interaction(w,'p'+i)?.label,'Открыть дверь')
  }
  const p=w.players.p0,q=w.players.p1,door=nearbyDoor(w,p)!
  assert.ok(door)
  assert.ok(canGive(w,'p0','p1','drink_01'))
  assert.ok(!traversable(scene,w,p,w.sites[0].outside!))
  assert.ok(!visible(w,p,w.sites[0].outside!,false))
  assert.ok(!doorwayFree(door,[pointOf(door)]))
  assert.ok(!isOpen(w,door))
  action(w,'p1','KeyE',idle)
  assert.ok(isOpen(w,door))
  assert.equal(interaction(w,'p0')?.label,'Закрыть дверь')
  assert.ok(traversable(scene,w,p,w.sites[0].outside!))
  assert.ok(visible(w,p,w.sites[0].outside!,false))
  assert.ok(!visible(w,p,{...q,level:1}))
  Object.assign(q,pointOf(door))
  action(w,'p0','KeyE',idle)
  assert.ok(isOpen(w,door),'Нельзя захлопнуть на напарнике')
  assert.ok(!carFits(scene,w.sites[0],{x:.6,y:.8}))
  assert.equal(bed(w),map.cot)
  assert.equal(caseSpot(w),map.case)
  const restored=restore(JSON.parse(JSON.stringify(w)),header.id,scene)
  assert.equal(isOpen(restored,door),true)
  assert.equal(restored.geo!.changes[door.id].rev,1)
  assert.throws(()=>restore(w,header.id))
  assert.throws(()=>restore({...w,geo:{...w.geo!,source:'other'}},header.id,scene))
  assert.throws(()=>restore({...w,sites:w.sites.map((s,i)=>i===0?{...s,x:s.x+.1}:s)},header.id,scene))
 })
}

test('GEO-07 • кольцо предзагрузки, два подхода, повторный вход и граница без подтверждения',()=>{
 const scene=buildScene(key),w=district(key,scene)
 const p=scene.map.plans.find(t=>t.level===0&&t.cells.length===4&&t.entry&&t.access&&t.approach&&
  t.walls.filter(e=>e.kind==='door').length===2&&!w.sites.some(s=>s.plan===t.id)&&
  !nearbyDoor(w,t.access)&&traversable(scene,w,t.access,t.access))!
 assert.ok(p)
 const a=streamState(),b=streamState()
 const point=(cell:string)=>{const [x,y]=cell.split(',').map(Number);return {x:64*x+32,y:64*y+32}}
 const first=nextTiles(scene,a,point(p.cells[0]))!,other=nextTiles(scene,b,point(p.cells.at(-1)!))!
 const fromA=receiveTiles(undefined,first),fromB=receiveTiles(undefined,other)
 assert.deepEqual(fromA.plans.get(p.id),fromB.plans.get(p.id))
 assert.equal(fromA.map.plans.filter(t=>t.id===p.id).length,1)
 assert.equal(fromB.map.plans.filter(t=>t.id===p.id).length,1)
 assert.equal(canAdvance(a,p.anchor,.41),false)
 assert.equal(confirmTiles(a,3333),false)
 assert.ok(confirmTiles(a,first.serial))
 assert.ok(canAdvance(a,p.anchor,.41))
 const far={x:1740,y:1830}
 assert.equal(canAdvance(a,far,.41),false)
 assert.equal(canAdvance(a,far,2.7),false)
 const second=nextTiles(scene,a,far)!
 assert.equal(second.header,undefined)
 const moved=receiveTiles(fromA,second)
 assert.ok(!moved.plans.has(p.id))
 assert.ok(!confirmTiles(a,first.serial))
 assert.ok(confirmTiles(a,second.serial))
 const third=nextTiles(scene,a,p.anchor)!
 assert.deepEqual(receiveTiles(moved,third).plans.get(p.id),fromB.plans.get(p.id))
 const player=w.players.person=spawnHero(w,'mechanic')
 const before={...player}
 tick(w,new Map([['person',{...idle,x:1,tiles:streamState()}]]))
 assert.equal(distance(player,before),0)
 const c=w.players.friend=spawnHero(w,'medic',1)
 const store=p
 const entrances=store.walls.filter(e=>e.kind==='door')
 assert.equal(entrances.length,2)
 for(const [i,id] of ['person','friend'].entries()){
  const actor=w.players[id],door=entrances[i]
  const start=offset(pointOf(door),door.normal!,-.9)
  const inside=offset(pointOf(door),door.normal!,.9)
  assert.ok(!planAt(scene,start))
  Object.assign(actor,start)
  assert.equal(nearbyDoor(w,actor)?.id,door.id)
  action(w,id,'KeyE',idle)
  assert.ok(isOpen(w,door))
  const path=findRoute(scene,w,inside,store.access!,'walk',.5)!
  assert.ok(path)
  for(const q of path){
   for(let j=0;j<800&&distance(q,actor)>.1;j++){
    tick(w,new Map([[id,{...idle,x:q.x-actor.x,y:q.y-actor.y,slow:distance(q,actor)<.5}]]))
   }
   assert.ok(distance(q,actor)<=.1,'Нет прохода к общему хранилищу')
  }
  assert.equal(planAt(scene,actor)?.id,store.id)
 }
 const count=()=>[player,c].reduce((n,x)=>n+Object.values(x.bag).reduce((a,b)=>a+b,0),0)
 const prior=count()
 assert.match(interaction(w,'person')!.label,/Обыскать/)
 action(w,'person','KeyE',idle);action(w,'friend','KeyE',idle)
 assert.equal(count(),prior+1)
 assert.equal(restore(w,key,scene).geo!.changes[store.id].rev,1)
})

test('GEN-02 • контрольные суммы геометрии, ролей и выдачи при перестановке, добавлении цветов и перезагрузке',()=>{
 const seed='55.79,49.12~rural'
 const layer=syntheticLayer(seed,'rural')
 const run=(reverse:boolean)=>{
  if(reverse){layer.features.reverse();layer.roads.reverse()}
  const {scene}=generate(layer,{id:seed,name:'Посёлок',kind:'synthetic',mode:'fill',lat:55.79,lon:49.12,seed,source:'test',date:'',terrain:'rural'})
  const result=scene.map.plans.map(({id,uses,shape,anchor,entry,walls,history})=>{
   const decorate=stream(seed,'facade',id)
   for(let j=0;j<(reverse?24:1);j++)decorate()
   return {id,uses,shape,anchor,entry,walls,history,items:locker(seed+id)}
  })
  return hash([scene.map.places,scene.map.routes,result])
 }
 assert.equal(run(false),run(true))
})

test('GEO-06 • южный полюс, остров и лес без искусственных улиц и без выхода за берег',()=>{
 for(const id of ['-90,0~polar','55.79,49.12~forest','51.5,-0.13~island']){
  const scene=buildScene(id,true)
  assert.equal(scene.map.roads.length,0)
  assert.ok(scene.map.spawn.every(q=>traversable(scene,{sites:[]},q,q)))
 }
 assert.throws(()=>buildScene('0,0~city'))
})
