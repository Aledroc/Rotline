import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {sceneWithInteriors,traversable} from '../worldgen/scene.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {local,world as project,mid,inBox} from '../interiors/geometry.ts'
import {axis,leftNormal,offset,inShape} from '../worldgen/shape.ts'
import {pass} from '../interiors/navigation.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'
// Same real native Vaduz OSM windows, first an older actual save, then new
// V9. No changed walls or synthetic plan. Saved starts inside each room;
// actual browser keys subsequently walk to the former narrow hall strip.
const region='osm-47.141,9.521~map',scene=buildScene(region),prior=sceneWithInteriors(scene,8)
assert.equal(scene.interiorVersion,9)
const world=district(region,scene),before=district(region,prior);world.mobs=[];before.mobs=[]
const cases=[['345087556',13,'dining','house'],['298497551',52,'exam','hospital']].map(([id,pane,kind,name],i)=>{
 const plan=scene.plans.get('osm/way/'+id+'@0/0/0'),old=floorOf(prior,prior.plans.get(plan.id)),f=floorOf(scene,plan),window=(f.facade??plan.walls).find(e=>e.id===plan.id+'~'+pane)
 assert.ok(window&&window.kind==='window');const a=local(f.frame,window.a),b=local(f.frame,window.b);let n=leftNormal(axis(a,b));if(!inShape(offset(mid({a,b}),n,.12),f.outline.shape))n={x:-n.x,y:-n.y}
 const target=project(f.frame,offset(mid({a,b}),n,.455),f.level),start=project(f.frame,offset(mid({a,b}),n,1.25),f.level),role=zoneAt(f,target)
 assert.equal(zoneAt(old,target).kind,'hall');assert.equal(role.kind,kind);assert.equal(zoneAt(f,start).id,role.id);assert.ok(inBox(local(f.frame,start),role.bounds)&&pass(f,local(f.frame,start),local(f.frame,target)));assert.ok(traversable(scene,world,start,target,'walk'))
 const prevId=randomUUID(),idNow=randomUUID();for(const [w,who,q] of [[before,prevId,target],[world,idNow,start]]){const p=w.players[who]=spawnHero(w,'mechanic',i);Object.assign(p,q);readyActor(w,who);assert.ok(clear(w,p),'same real native safe actor start')}
 return {id,window,old,f,target,start,role,name,prevId,idNow}
})
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
const reached=(p,c)=>dist(p,c.target)<.17&&zoneAt(c.old,p).kind==='hall'&&zoneAt(c.f,p).id===c.role.id
async function shot(v,name){await v.page.bringToFront();await v.page.mouse.move(900,600);await v.page.mouse.wheel(0,200);await v.page.waitForTimeout(350);await v.shot(name)}
async function walk(v,c){await v.page.bringToFront();await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());const k=v.page.keyboard;await k.down('c');try{for(let i=0;i<100&&!reached(v.me,c);i++){
 const x=c.target.x-v.me.x,y=c.target.y-v.me.y,score=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),at=local(c.f.frame,v.me),ranked=dirs.slice().sort((a,b)=>score(b)-score(a)),next=ranked.find(q=>{const len=Math.hypot(q.x,q.y);return pass(c.f,at,local(c.f.frame,{x:v.me.x+q.x/len*.075,y:v.me.y+q.y/len*.075}))})??ranked[0],tick=v.world.t
 for(const key of next.keys)await k.down(key);try{await v.wait((_,w)=>w.t>tick,'actual walking tick',1200)}finally{for(const key of next.keys.slice().reverse())await k.up(key)}await v.page.waitForTimeout(70)
 }}finally{await k.up('c')}
 assert.ok(reached(v.me,c),JSON.stringify({name:c.name,target:c.target,at:{x:v.me.x,y:v.me.y},old:zoneAt(c.old,v.me).kind,now:zoneAt(c.f,v.me).kind}))
}
await playtest({world:before,port:5453,production:true,viewport:{width:1600,height:900}},async({open})=>{
 for(const c of cases){const v=await open('v8-'+c.name,c.prevId);await v.wait((p,w)=>w.geo.interiors===8&&dist(p,c.target)<.13,'actual historical same window');await v.page.waitForFunction(label=>document.querySelector('#taskInfo .place')?.textContent?.includes(label),c.old.zones[0].label);await shot(v,'v8-original-'+c.name);await v.page.goto('about:blank')}
})
await playtest({world,port:5454,production:true,viewport:{width:1600,height:900}},async({open,restart,read})=>{
 const results=[]
 for(const c of cases){const v=await open('v9-'+c.name,c.idNow);await v.wait((p,w)=>w.geo.interiors===9&&dist(p,c.start)<.2,'actual new world native room');assert.equal(v.tiles.interiorVersion,9);await walk(v,c);await v.page.waitForFunction(label=>document.querySelector('#taskInfo .place')?.textContent?.includes(label),c.role.label);await shot(v,'v9-actual-'+c.name);await v.page.keyboard.press('x');await v.page.waitForTimeout(250);await v.shot('v9-opposite-'+c.name);
  results.push({name:c.name,plan:c.f.id,window:c.window.id,old:'hall',role:c.role.kind,distance:dist(v.me,c.target),actualWalk:dist(v.me,c.start)});await v.page.goto('about:blank')
 }
 await restart();const c=cases[1],v=await open('v9-restored-hospital',c.idNow);await v.wait((p,w)=>w.geo.interiors===9&&reached(p,c),'actual saved position and facade role');assert.equal(read().geo.interiors,9);await v.page.waitForFunction(label=>document.querySelector('#taskInfo .place')?.textContent?.includes(label),c.role.label);await v.shot('v9-actual-restart');console.log('ROTLINE_ACTUAL_GENERAL_FACADE_BROWSER '+JSON.stringify({results,savedVersion:9,actualRestart:true,identicalPhysicalWindows:true}))
})
