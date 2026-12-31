import test from 'node:test'
import assert from 'node:assert/strict'
import {action,tick,interaction,visible,spawnHero,district,caseSpot,cfg} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {findRoute} from '../worldgen/route.ts'
import {distance,type XY} from '../worldgen/spatial.ts'
import {lerp} from '../worldgen/shape.ts'
import {planAt} from '../worldgen/scene.ts'
import {normalizeYaw,vanPhysics} from '../worldgen/van-dynamics.ts'
import {vanSeatDoorOffset} from '../worldgen/van-seat-door.ts'
import {restore} from '../persistence.ts'

for(const key of [OSM[0].map.id,OSM[1].fill.id,'55.79,49.12~city','training']){
 test('Зелёная лампа пешком • '+key,()=>{
  const scene=buildScene(key),w=district(key,scene)
  const p=w.players.walker=spawnHero(w,'mechanic')
  const home=w.sites[0],garage=w.sites[2],station=w.sites[3],clinic=w.sites[4]
  const [toGarage,toStation,toClinic,back]=scene.map.routes
  const activate=(key='KeyE')=>action(w,'walker',key,{x:0,y:0})
  const use=(match:RegExp)=>{
   const prompt=interaction(w,'walker')
   assert.match(prompt?.label??'',match)
   activate()
  }
  let walked=0
  function go(q:XY){
   let stuck=0
   for(let step=0;step<15000;step++){
    const d=distance(q,p)
    if(d<.085)return
    if(p.body.some(z=>z.loss>.1)&&p.bag.med_01)activate('KeyH')
    const z=w.mobs.find(z=>distance(z,p)<2.33&&visible(w,p,z,false))
    if(z&&!p.cool)action(w,'walker','hit',{x:z.x-p.x,y:z.y-p.y})
    const before={x:p.x,y:p.y}
    const input={x:q.x-p.x,y:q.y-p.y,run:d>1,slow:d<.42}
    tick(w,new Map([['walker',input]]))
    assert.equal(w.dead.length,0,'Герой погиб по дороге')
    const moved=distance(p,before)
    walked+=moved
    assert.ok(moved<=cfg.run/cfg.hz+.001,'Скачок позиции')
    stuck=moved<.005?stuck+1:0
    if(stuck>10)assert.fail('Преграда '+JSON.stringify([before,q,w.t]))
   }
   assert.fail('Не пройден путь до '+JSON.stringify(q))
  }
  function follow(path:XY[]){
   assert.ok(path)
   for(const q of path)go(q)
  }
  function visit(s:typeof home,label:RegExp){
   go(lerp(s.outside!,s.door!,1/3))
   if(!s.open)use(/Открыть дверь/)
   go(s)
   assert.equal(planAt(scene,p)?.id,s.plan)
   use(label)
  }
  use(/Открыть дверь/);go(home);use(/Обыскать/)
  assert.equal(p.bag.signal_01,1)
  follow(toGarage)
  visit(garage,/Обыскать/)
  assert.equal(p.bag.auto_01,1)
  follow(toGarage.slice().reverse())
  // Walk to the actual driver door, including rotated vans.
  const van=w.sites[1],yaw=normalizeYaw(van.yaw),[u,side]=vanSeatDoorOffset(0),v=side*(vanPhysics.halfWidth+.6)
  const driver={x:van.x+u*Math.cos(yaw)-v*Math.sin(yaw),y:van.y+u*Math.sin(yaw)+v*Math.cos(yaw)}
  const toVan=findRoute(scene,w,home.outside!,driver,'cart',1)!
  follow(toVan)
  use(/Установить батарею/)
  assert.ok(w.fixed)
  follow(toVan.slice().reverse());follow(toGarage);follow(toStation)
  visit(station,/Обыскать/)
  assert.equal(p.bag.signal_02,1)
  follow(toClinic)
  if(key==='training'){
   go(lerp(clinic.outside!,clinic.door!,1/3))
   use(/Открыть дверь/)
   go(clinic)
   go({x:1104,y:996});go({x:1104,y:995.25})
   use(/Открыть дверь/)
   go({x:1104,y:991});go(scene.map.service!)
   use(/резервный блок/)
   assert.equal(p.bag.power_05,1)
   go({x:1104,y:991});go({x:1104,y:996})
   go({x:1103,y:996.7})
   use(/Открыть дверь/)
  }else visit(clinic,/резервный блок/)
  go(caseSpot(w));use(/термокейс/)
  if(key==='training')go({x:1103,y:996})
  assert.equal(p.bag.clinic_12,1)
  go(clinic);follow(back);go(home)
  use(/Подключить блок/);use(/Убрать кейс/)
  activate('Digit1');activate('Digit2');use(/эфир/)
  assert.ok(w.sent&&w.fixed&&w.power&&!w.spoiled&&w.stored)
  assert.ok(w.sites.filter((_,i)=>i!==1).every(s=>s.empty))
  const restored=restore(JSON.parse(JSON.stringify(w)),key,scene)
  assert.deepEqual(restored.players.walker.bag,p.bag)
  assert.ok(restored.sent&&restored.stored)
  console.log(key,Math.round(walked),'м,',w.t,'тиков,',Math.ceil(p.hp),'HP, оставшийся холод',w.cold)
 })
}
