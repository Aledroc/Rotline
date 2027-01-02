import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {priorityFixture} from '../tests/electrical-priority-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{w,node,expert,novice,source}=priorityFixture(ids)
const opt=(v,op)=>v.page.locator('#actions button[data-choice^='+JSON.stringify(JSON.stringify([node.id,op]).slice(0,-1)+',')+']')
const chosen=state=>state.geo.changes[node.id]?.powerPriority
const watts=state=>(state.fridge?48:0)+(state.radio?8:0)+(state.lamps?16:0)
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,JSON.stringify({a,b}))
const finiteSource=(saved,max=60)=>{const physical=saved.store.items[source.id];assert(saved.store.equipment.power_05===source.id&&physical.parent==='home/power'&&physical.charge<=max+1e-6&&physical.charge>=saved.charge-1e-6&&physical.charge-saved.charge<=20*72/2700+1e-6&&verify(saved.store));return physical.charge}
const captureRate=async(view,load,name)=>{const a={t:view.world.t,charge:view.world.charge};await view.wait((_,state)=>state.t>=a.t+20&&watts(state)===load,'actual elapsed '+load+'W');const b={t:view.world.t,charge:view.world.charge};close(a.charge-b.charge,(b.t-a.t)*load/2700);await view.shot(name);return{start:a,end:b,ticks:b.t-a.t,drain:a.charge-b.charge,load}}
const choose=async(v,op)=>{await v.page.bringToFront();await v.hold();const button=opt(v,op);await button.waitFor();assert.equal(await button.getAttribute('aria-disabled'),'false');await button.click()}
await playtest({world:w,production:true,port:5508},async({open,read,restart})=>{
 const [a,b]=await Promise.all([open('priority-expert',expert),open('priority-novice',novice)])
 await a.wait((_,state)=>state.insights?.electricalPriority===true&&watts(state)===72,'actual expert and all real loads');await b.wait((_,state)=>!state.insights?.electricalPriority&&state.insights?.hints.some(t=>t.includes('72 Вт')),'actual novice level3 private load hint')
 await b.page.bringToFront();await b.hold();assert.equal(await opt(b,'priority-fridge').count(),0);await b.shot('actual-priority-level3-no-config');await b.page.keyboard.press('Escape')
 await a.page.bringToFront();const baseline=await captureRate(a,72,'actual-priority-before-72W');await a.hold();const fridge=opt(a,'priority-fridge');await fridge.waitFor();assert.equal(await fridge.getAttribute('aria-disabled'),'false');await a.shot('actual-priority-level7-menu');await fridge.click()
 await a.wait((p,state)=>!p.job&&chosen(state)==='fridge'&&state.fridge&&!state.radio&&!state.lamps&&read().geo.changes[node.id]?.powerPriority==='fridge'&&!read().radio&&!read().lamps,'actual completed selection and real finite load shed');await b.wait((_,state)=>chosen(state)==='fridge'&&watts(state)===48,'actual peer sees current shared priority and lines')
 const selected=await captureRate(a,48,'actual-priority-after-48W');await a.hold();const status=opt(a,'priority-info');await status.waitFor();assert.match(await status.textContent(),/Приоритет: Холодильник.*48 Вт.*Радио, Освещение/);await a.shot('actual-priority-selected-lines-off');await a.page.keyboard.press('Escape')
 await b.page.bringToFront();await b.hold();await opt(b,'priority-info').waitFor();assert.equal(await opt(b,'priority-off').count(),0);await b.shot('actual-priority-peer-status');await b.page.keyboard.press('Escape')
 const before=read();const sourceBefore=finiteSource(before);assert(sourceBefore<60)
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 const z=await open('priority-expert-restart',expert);await z.wait((_,state)=>chosen(state)==='fridge'&&state.fridge&&!state.radio&&!state.lamps,'real restored same priority and loads');assert(read().charge<=before.charge+1e-6);await z.hold();await opt(z,'priority-info').waitFor();await z.shot('actual-priority-restart');await z.page.keyboard.press('Escape')
 await choose(z,'priority-off');await z.wait((p,state)=>!p.job&&!chosen(state)&&!read().geo.changes[node.id]?.powerPriority,'explicit real priority off');assert(z.world.fridge&&!z.world.radio&&!z.world.lamps,'no auto-on after removing priority')
 await z.page.keyboard.press('Digit2');await z.wait((_,state)=>state.radio&&watts(state)===56&&!chosen(state),'actual radio switch acknowledged in its own authoritative tick');await z.page.keyboard.press('Digit3');await z.wait((_,state)=>state.lamps&&watts(state)===72&&!chosen(state),'existing actual manual toggles restored, no restrictions');await z.shot('actual-priority-manual-restored');const final=read();const sourceAfter=finiteSource(final,sourceBefore);assert(sourceAfter<60)
 console.log('ROTLINE_ACTUAL_PRIORITY_BROWSER '+JSON.stringify({node:node.id,source:source.id,baseline,selected,peer:true,noviceDenied:true,realRestart:true,noAutoOn:true,manualRestored:true,sourceSame:true,sourceBefore,sourceAfter,profiles:3}))
})
