import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {fourthBedWorld} from '../tests/fourth-bed-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {segmentDistance2} from '../worldgen/shape.ts'
import {planAt,traversable,pointOf} from '../worldgen/scene.ts'
import {playtest} from './playtest.mjs'
// Actual imported source residence, physical base board installed with the
// existing real hammer/bed/exit transaction during isolated fixture setup.
// Real Chromium discovers and escorts the one survivor through its doorway.
const ids=[randomUUID(),randomUUID()],{w:world,scene,npc,at,home,f,board,door,outside,inside,access,inner,approachPath}=fourthBedWorld(ids)
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,read,near=.16){await v.page.bringToFront();await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());const k=v.page.keyboard;await k.down('c');try{for(let i=0;i<130;i++){
 const dx=target.x-v.me.x,dy=target.y-v.me.y,d=Math.hypot(dx,dy);if(d<near)return
 const r=v.world.fourthBed??read().campaign.fourthBed;if(r.phase==='escorting'&&distance(v.me,r)>2.8){await v.page.waitForTimeout(140);continue}
 const score=q=>(q.x*dx+q.y*dy)/Math.hypot(q.x,q.y),ranked=dirs.slice().sort((a,b)=>score(b)-score(a)),snap=read(),n=ranked.find(q=>{const len=Math.hypot(q.x,q.y);return traversable(scene,snap,v.me,{x:v.me.x+q.x/len*.10,y:v.me.y+q.y/len*.10,level:0},'walk')})??ranked[0]
 for(const key of n.keys)await k.down(key);await v.page.waitForTimeout(d>.6?120:60);for(const key of n.keys.slice().reverse())await k.up(key);await v.page.waitForTimeout(70)
 }assert.fail('native escort route blocked '+JSON.stringify({target,player:[v.me.x,v.me.y],npc:read().campaign.fourthBed}))}finally{await k.up('c')}}
const act=async(v,label)=>{await v.page.bringToFront();const buttons=await v.hold(),button=buttons.filter({hasText:label}).first();await button.waitFor();assert.equal(await button.isDisabled(),false,label);await button.click();await v.page.keyboard.press('Escape')}
const story=(read)=>read().campaign.fourthBed
await playtest({world,production:true,port:5471,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('fourth-bed-owner',ids[0]),b=await open('fourth-bed-peer',ids[1]);await a.wait((p,v)=>!!v.fourthBed&&distance(p,at)<.2,'actual visible survivor');const start={x:story(read).x,y:story(read).y};assert.equal(a.world.campaign.fourthBed,undefined);assert.equal(a.world.fourthBed.found,false);await a.page.mouse.move(640,350);for(let n=0;n<3;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(200);await a.shot('actual-fourth-bed-discovered')
 await act(a,'Поговорить с Искрой');await a.wait((p,v)=>v.fourthBed?.found&&p.notice?.text.includes('Ночлега нет'),'actual found story');await a.shot('actual-fourth-bed-dialogue');await act(a,'Сопровождать Искру');await a.wait((p,v)=>v.fourthBed?.ownEscort,'true owner escort');await b.page.bringToFront();const options=await b.hold();assert.equal(await options.filter({hasText:'Сопровождать Искру'}).count(),0);await b.page.keyboard.press('Escape')
 for(const q of approachPath.slice(1))await steer(a,q,read);if(door.kind==='door'&&!read().geo.changes[door.id]?.open){await act(a,'Открыть дверь');await a.wait((p,v)=>v.geo.changes[door.id]?.open,'actual original door opened')}
 await steer(a,inside,read);for(const q of inner.slice(1)){const from=a.me,blocked=f.walls.find(e=>e.kind==='door'&&!read().geo.changes[e.id]?.open&&segmentDistance2(from,q,e.a,e.b)<.3**2);if(blocked){const middle=pointOf(blocked),n=distance(from,middle);if(n>1.15)await steer(a,{x:middle.x+(from.x-middle.x)*.83/n,y:middle.y+(from.y-middle.y)*.83/n,level:0},read,.13);await act(a,'Открыть дверь');await a.wait((p,v)=>!!v.geo.changes[blocked.id]?.open,'actual inside door opened')}await steer(a,q,read)}await a.wait(()=>planAt(scene,story(read))?.id===home.id,'same NPC physically entered actual home',18000)
 let r=story(read),d=distance(a.me,r);if(d>1.3)await steer(a,{x:r.x+(a.me.x-r.x)*1.24/d,y:r.y+(a.me.y-r.y)*1.24/d,level:0},read,.10);await a.wait((p,v)=>v.fourthBed?.ownEscort&&distance(p,v.fourthBed)<1.4,'inside real base and reachable NPC');await a.shot('actual-fourth-bed-escorted')
 await act(a,'Предложить свободную койку');await a.wait(()=>story(read).phase==='settled','actual NPC walks through local home to assigned spare bed',45000);r=story(read);assert.notEqual(r.target.bed,read().store.baseClaims[board.id].bed);assert.ok(distance(r,r.target.stand)<.025);assert.ok(distance(r,start)>1);const saved={x:r.x,y:r.y,bed:r.target.bed};await a.shot('actual-fourth-bed-assigned')
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')));await restart();const next=await open('fourth-bed-restored',ids[0]);await next.wait(()=>story(read).phase==='settled','actual same assigned resident after restart');assert.equal(story(read).target.bed,saved.bed);assert.equal(distance(story(read),saved),0);assert.equal(read().store.baseClaims[board.id].owner,next.id)
 // Walk real native interior route to the assigned person's stand if not
 // already reachable, to hear the actual base exit/water report after restart.
 const {interiorPath}=await import('../interiors/navigation.ts'),{floorOf}=await import('../interiors/layout.ts'),restoredFloor=floorOf(scene,home),dest=story(read),route=interiorPath(restoredFloor,next.me,dest);assert.ok(route);for(const q of route.slice(1)){if(distance(next.me,dest)<=1.2)break;const rd=distance(q,dest),dp=distance(next.me,dest),goal=rd<.05&&dp>1.2?{x:dest.x+(next.me.x-dest.x)*1.05/dp,y:dest.y+(next.me.y-dest.y)*1.05/dp,level:0}:q;if(!traversable(scene,read(),next.me,goal,'walk')){await act(next,'Открыть дверь')}await steer(next,goal,read,.14)}
 await next.page.setViewportSize({width:800,height:600});await act(next,'Поговорить с Искрой');await next.wait(p=>p.notice?.text.includes('местный запас питьевой воды')&&p.notice.text.includes('Выход'),'real duty report');await next.shot('actual-fourth-bed-duty-compact')
 console.log('ROTLINE_ACTUAL_FOURTH_BED_BROWSER '+JSON.stringify({region:world.region,origin:npc.origin,actualBed:saved.bed,primaryBed:read().store.baseClaims[board.id].bed,actualTravel:distance(start,saved),actualDoor:door.id,peerCannotClaim:true,exactRestart:true,nativeProfiles:3,dutyReport:next.me.notice.text}))
})
