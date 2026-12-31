import assert from 'node:assert/strict'
import type {World} from '../sim.ts'
import {clear,visible} from '../sim.ts'
import type {Scene,Position} from '../worldgen/scene.ts'
import {planAt,waterAt} from '../worldgen/scene.ts'
import {halfDay,makePlot,sowPlot} from '../inventory/garden.ts'
import {grant} from '../inventory/actors.ts'
import {fluid,touch,rootOf} from '../inventory/ledger.ts'

export function gardenFixture(w:World,scene:Scene,ids:string[]){
 const start=scene.map.spawn[0]
 let a:Position|undefined,b:Position|undefined
 const fits=(p:Position)=>clear(w,p)&&!planAt(scene,p)&&!waterAt(scene,p)
 for(let y=-10;y<=10&&!a;y++)for(let x=-10;x<=10&&!a;x++){
  const p={x:start.x+x,y:start.y+y,level:0}
  const q={x:p.x+2.2,y:p.y,level:0}
  if(fits(p)&&fits(q)&&visible(w,p,q,false)){a=p;b=q}
 }
 assert.ok(a&&b,'Two accessible outdoor beds')
 w.t=halfDay+10;w.mobs=[]
 const novice=w.players[ids[0]],mentor=w.players[ids[1]]
 Object.assign(novice,a,{online:true});Object.assign(mentor,b,{online:true})
 novice.skills.farming.level=3;mentor.skills.farming.level=7
 // Both are old saved players; their actual skill levels are private.
 const hoe=grant(w,ids[0],'farm_05'),seedling=grant(w,ids[0],'farm_12')
 const can=grant(w,ids[0],'farm_04')
 can.fluid=fluid('drink_01',1000);touch(w.store!,can)
 const tool=grant(w,ids[1],'farm_05')
 for(const [id,v] of [[ids[0],hoe],[ids[0],seedling],[ids[0],can],[ids[1],tool]] as const)assert.equal(rootOf(w.store!,v).owner,id)
 // Ripe in ONE ordinary half-day check. Uses an earlier saved partial crop,
 // not an injected produce item. Browser performs the actual harvest.
 const old=makePlot(b,w.t-halfDay);assert.ok(sowPlot(old,'farm_07',7,w.t-halfDay))
 old.stage=100-100/24;old.water=65;old.nutrients=70
 w.store!.plots=[old]
 return {novice,mentor,hoe,seedling,can,tool,at:a,ripe:b}
}
