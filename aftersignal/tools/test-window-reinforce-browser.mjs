import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {grant,ground,rollDrops} from '../inventory/actors.ts'
import {issue,verify} from '../inventory/ledger.ts'
import {initialize} from '../inventory/state.ts'
import {change,windowBoardHealth} from '../worldgen/scene.ts'
import {windowFixture} from '../tests/window-reinforce-fixture.ts'
import {windowStockKey} from '../interiors/window-stock.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
world.mobs=[];const s=initialize(world,'browser-board-window'),f=windowFixture(world,scene),key=f.first.id
Object.assign(world.players[ids[0]],f.a);Object.assign(world.players[ids[1]],f.other)
change(world,key,{open:true,broken:true,cleaned:true})
const tools=ids.map(id=>({hammer:grant(world,id,'tools_01'),nails:grant(world,id,'build_06',4)})),floor=ground(s,world.players[ids[0]],'Доски от мебели'),boards=[issue(s,floor,'build_01'),issue(s,floor,'build_01')]
rollDrops(world)
await playtest({world,port:5287},async({open,read,restart})=>{
 const a=await open('board-worker',ids[0]),b=await open('board-partner',ids[1]);await a.page.bringToFront()
 // Work on this actual split window in the native context menu; both clients
 // see the shared resource and cannot spend the same 1.8 metre planks twice.
 await a.page.keyboard.press('q');await a.page.keyboard.press('q')
 await a.page.mouse.move(640,350);for(let n=0;n<6;n++)await a.page.mouse.wheel(0,-100)
 await a.shot('window-before')
 const choose=async(view,text)=>{await view.page.bringToFront();const buttons=await view.hold();await buttons.filter({hasText:text}).first().click()}
 await choose(a,'Заколотить окно');await a.wait(p=>p.job?.subject===key,'native timed construction')
 await choose(b,'Заколотить окно');await b.wait(p=>p.notice?.text?.includes('доски'),'same ground stock unavailable to second job')
 assert.ok(!b.me.job)
 await a.wait((p,w)=>!p.job&&w.geo.changes[key]?.windowBoards===80,'one complete reinforcement',16000)
 await b.wait((p,w)=>w.geo.changes[key]?.windowBoards===80,'same state remote')
 assert.equal(windowBoardHealth(a.world,f.second),80);assert.equal(windowBoardHealth(a.world,f.pier),0)
 assert.ok(boards.every(v=>read().store.items[v.id]?.parent===windowStockKey(key)));assert.equal(read().store.items[tools[0].nails.id],undefined);assert.equal(read().store.items[tools[1].nails.id].count,4)
 await a.page.bringToFront();await a.shot('window-boarded')
 const sockets=[0,0],frames=[a.frames,b.frames]
 for(const [i,v] of [a,b].entries())v.page.on('websocket',socket=>{if(new URL(socket.url()).pathname==='/play')sockets[i]++})
 await restart();await a.wait((_,w)=>sockets[0]>0&&a.frames>frames[0]&&w.geo.changes[key]?.windowBoards===80,'same split window after restart',25000);await b.wait((_,w)=>sockets[1]>0&&b.frames>frames[1]&&w.geo.changes[key]?.windowBoards===80,'remote after restart',25000)
 await a.page.locator('#task').waitFor();await choose(a,'Снять доски')
 await b.wait((_,w)=>w.geo.changes[key]?.windowBoards===0,'shared removal',12000)
 const saved=read();assert.equal(saved.geo.changes[key].broken,true);assert.equal(saved.geo.changes[key].open,true)
 assert.equal(Object.values(saved.store.items).filter(v=>v.definitionId==='build_01').length,1);assert.equal(saved.store.items[boards[0].id],undefined);assert.ok(saved.store.items[boards[1].id]);assert.equal(saved.store.roots[windowStockKey(key)],undefined);assert.ok(verify(saved.store))
 await a.shot('window-cleared')
 console.log('Actual split-window geometry: two clients, one shared construction, no duplicate material, same window survives restart, one salvaged board, original broken/open state restored and pier unchanged')
})
