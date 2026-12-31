import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {pointOf,planAt,traversable} from '../worldgen/scene.ts'
import {distance,cellId} from '../worldgen/spatial.ts'
import {populate} from '../infected/origin.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),player=world.players[id]=spawnHero(world,'mechanic')
let selected
for(const plan of scene.map.plans){
 if(plan.level!==0)continue
 for(const e of floorOf(scene,plan)?.facade??plan.walls){
  if(e.kind!=='window'||e.interior||distance(e.a,e.b)<.82)continue
  const mid={...pointOf(e),level:0},n=leftNormal(axis(e.a,e.b))
  for(const side of [-1,1]){
   const a={...offset(mid,n,.9*side),level:0},b={...offset(mid,n,-.75*side),level:0},p={...offset(mid,n,-1.4*side),level:0}
   if(!planAt(scene,a)&&planAt(scene,p)&&traversable(scene,world,a,a)&&traversable(scene,world,b,b)&&traversable(scene,world,p,p)&&traversable(scene,world,a,b,'walk',e.id)&&traversable(scene,world,a,p,'vision')){selected={e,mid,a,b,p};break}
  }
  if(selected)break
 }
 if(selected)break
}
assert.ok(selected,'actual outside-to-inside window')
const {e,mid,a,b,p}=selected
Object.assign(player,p)
const mob={...a,hp:78,cool:100,form:'ordinary',sight:{yaw:Math.atan2(p.y-a.y,p.x-a.x),progress:{}},populationSlot:0}
const cell=cellId(mob);mob.populationGroup=cell;populate(world,mob,'resident');mob.form='ordinary'
world.mobs=[mob];world.population={version:1,groups:{[cell]:{id:cell,cell,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}},last:0}
const uid=mob.uid,root=mob.lootRoot,items=[...world.store.roots[root].contents]
await playtest({world,port:5304,production:true},async({open,read})=>{
 const v=await open('window-infected',id)
 const before=await v.page.evaluate(()=>document.querySelector('#keys').getBoundingClientRect().width)
 assert.ok(before<310)
 await v.wait((_,w)=>w.mobs.some(z=>z.uid===uid&&z.bashing),'first physical reach before entry')
 await v.shot('infected-window-reach')
 await v.wait((_,w)=>w.geo.changes[e.id]?.broken===true,'real window glass broken')
 await v.wait((_,w)=>w.mobs.some(z=>z.uid===uid&&distance(z,b)<.4),'same enemy on inside landing',12000)
 await v.shot('infected-window-inside')
 const saved=read(),z=saved.mobs.find(z=>z.uid===uid)
 assert.ok(z&&planAt(scene,z))
 assert.deepEqual(saved.store.roots[root].contents,items);assert.ok(planAt(scene,saved.store.roots[root].where))
 assert.equal(v.world.mobs.find(z=>z.uid===uid).heard,undefined)
 console.log('Actual ground-floor window: public reach pose, glass breaks, same living infected crosses to real inside landing, inventory follows and private memory is not public.')
})
