import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {grant,ground,rollDrops} from '../inventory/actors.ts'
import {issue,touch,verify} from '../inventory/ledger.ts'
import {initialize} from '../inventory/state.ts'
import {change,windowBoardHealth} from '../worldgen/scene.ts'
import {windowFixture} from '../tests/window-reinforce-fixture.ts'
import {buildingDoors} from '../tests/building-skill-fixture.ts'
import {windowStockKey} from '../interiors/window-stock.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=Array.from({length:4},()=>randomUUID())
world.mobs=[];delete world.settlement.day;for(const [i,id] of ids.entries()){
 const p=world.players[id]=spawnHero(world,'mechanic',i);p.skills.building.level=[2,7,2,3][i];p.online=true
}
const s=initialize(world,'browser-building-skills'),f=windowFixture(world,scene),key=f.first.id,mounted=windowStockKey(key)
Object.assign(world.players[ids[0]],f.a);Object.assign(world.players[ids[1]],f.other);change(world,key,{open:true,broken:true,cleaned:true})
const hammer=grant(world,ids[0],'tools_01'),expertHammer=grant(world,ids[1],'tools_01'),nails=grant(world,ids[0],'build_06',4),floor=ground(s,world.players[ids[0]],'Доски от мебели'),boards=[issue(s,floor,'build_01'),issue(s,floor,'build_01')];boards[0].durability=80;boards[1].durability=90;touch(s,...boards)
for(const id of ids.slice(2)){grant(world,id,'tools_02');grant(world,id,'salvage_11');grant(world,id,'build_09');grant(world,id,'build_07',4)}
const [novice,expert]=buildingDoors(world,scene,ids.slice(2),[f.a,f.other]);rollDrops(world)
await playtest({world,production:true,port:5438,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const [a,b,c,d]=await Promise.all(ids.map((id,i)=>open('building-skill-'+i,id)));await d.page.setViewportSize({width:800,height:600})
 const choose=async(x,label,expect)=>{await x.page.bringToFront();const buttons=await x.hold(),button=buttons.filter({hasText:label}).first();await button.waitFor();if(expect)assert.match(await button.textContent(),expect);await button.click()}
 await a.page.bringToFront();await a.page.keyboard.press('q');await a.page.keyboard.press('q');await a.page.mouse.move(640,350);for(let n=0;n<6;n++)await a.page.mouse.wheel(0,-100)
 await a.shot('actual-building-window-before');await choose(a,'Заколотить окно');await a.wait(p=>p.job?.subject===key,'native timed construction')
 await c.page.bringToFront();let menu=await c.hold();assert.match(await menu.filter({hasText:'Установить засов'}).first().textContent(),/\+60 HP/);await c.shot('actual-building-level2-door-option');await menu.filter({hasText:'Установить засов'}).first().click();await c.wait(p=>p.job?.subject===novice.door.id,'actual novice door work')
 await d.page.bringToFront();menu=await d.hold();assert.match(await menu.filter({hasText:'Установить засов'}).first().textContent(),/\+80 HP/);await d.shot('actual-building-level3-door-option');await menu.filter({hasText:'Установить засов'}).first().click();await d.wait(p=>p.job?.subject===expert.door.id,'actual skilled door work')
 await a.wait((p,w)=>!p.job&&w.geo.changes[key]?.windowBoards===80,'actual window board layer',20000);await b.wait((p,w)=>w.geo.changes[key]?.windowBoards===80,'actual peer layer');assert.equal(windowBoardHealth(a.world,f.pier),0);assert.equal(a.world.geo.changes[key].windowMounted,true)
 await a.page.bringToFront();await a.shot('actual-building-window-mounted');const mid=read();assert.deepEqual(mid.store.roots[mounted].contents,boards.map(v=>v.id));assert.ok(boards.every(v=>mid.store.items[v.id]?.parent===mounted));assert.equal(mid.store.items[nails.id],undefined)
 await c.wait((p,w)=>!p.job&&w.geo.changes[novice.door.id]?.strength===60,'native 60 HP bolt',20000);await d.wait((p,w)=>!p.job&&w.geo.changes[expert.door.id]?.strength===80,'native 80 HP bolt',20000);await c.page.bringToFront();await c.shot('actual-building-door-level2-complete');await d.page.bringToFront();await d.shot('actual-building-door-level3-complete')
 await Promise.all([a,b,c,d].map(x=>x.page.goto('about:blank')));await restart();const [e,g]=await Promise.all([open('building-window-restored',ids[0]),open('building-expert-restored',ids[1])]);await e.wait((p,w)=>w.geo.changes[key]?.windowMounted===true&&w.geo.changes[novice.door.id]?.strength===60&&w.geo.changes[expert.door.id]?.strength===80,'real mounted and door states after restart')
 const saved=read();assert.deepEqual(saved.store.roots[mounted].contents,boards.map(v=>v.id));assert.deepEqual(boards.map(v=>saved.store.items[v.id].durability),[80,90]);await g.page.bringToFront();await g.page.keyboard.press('q');await g.page.keyboard.press('q');await g.page.mouse.move(640,350);for(let n=0;n<6;n++)await g.page.mouse.wheel(0,-100)
 menu=await g.hold();const remove=menu.filter({hasText:'Снять доски'}).first();assert.match(await remove.textContent(),/возврат 2 из 2 досок.*навык 7/);await g.shot('actual-building-level7-recovery-option');await remove.click();await e.wait((p,w)=>w.geo.changes[key]?.windowMounted===false&&w.geo.changes[key]?.windowBoards===0,'actual expert removal',16000)
 const done=read();assert.equal(done.store.roots[mounted],undefined);assert.deepEqual(boards.map(v=>done.store.items[v.id].durability),[80,90]);assert.ok(boards.every(v=>done.store.roots[done.store.items[v.id].parent]?.kind==='ground'));assert.ok(verify(done.store));assert.equal(done.geo.changes[key].broken,true);await g.page.bringToFront();await g.page.keyboard.press('i');await g.wait(()=>g.inventory?.items.some(v=>v.id===boards[0].id)&&g.inventory?.items.some(v=>v.id===boards[1].id),'actual returned original items visible');await g.shot('actual-building-level7-returned-boards')
 console.log('ROTLINE_ACTUAL_BUILDING_SKILLS '+JSON.stringify({noviceDoor:60,expertDoor:80,window:key,boardIds:boards.map(v=>v.id),durability:[80,90],sameMountedAfterRestart:true,returnedBoth:true,actualPublicSkillLabels:true}))
})
