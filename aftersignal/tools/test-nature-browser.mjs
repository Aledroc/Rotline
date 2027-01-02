import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {natureFixture} from '../tests/nature-fixture.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],{w,source,expert,novice}=natureFixture(ids,'fresh_15',true)
const produced=state=>Object.values(state.store.items).filter(v=>v.source?.startsWith('forage/'))
const opt=x=>x.page.locator('#actions button[data-choice^='+JSON.stringify('["forage/')+']')
const waitOffer=async(x,depleted)=>x.wait((_,state)=>!!state.insights?.forage&&Boolean(state.insights.forage.reason)===depleted,'actual local natural cell '+(depleted?'depleted':'available'))
const menu=async x=>{await x.page.bringToFront();await x.hold();await opt(x).waitFor()}
await playtest({world:w,production:true,port:5510},async({open,read,restart})=>{
 const [a,b]=await Promise.all([open('nature-expert',expert),open('nature-novice',novice)])
 await waitOffer(a,false);await waitOffer(b,false);assert.equal(a.world.insights.forage.subject,b.world.insights.forage.subject)
 await menu(b);assert.match(await opt(b).textContent(),/Собрать природный ресурс/);assert.doesNotMatch(await opt(b).textContent(),/Грибы|Следующее пополнение/);await b.shot('actual-nature-novice');await b.page.keyboard.press('Escape')
 await menu(a);assert.match(await opt(a).textContent(),/Грибы.*Следующее пополнение/);await a.shot('actual-nature-expert')
 await opt(a).click();await a.wait(p=>p.job?.op==='forage-gather','actual expert timed harvest')
 await menu(b);if(await opt(b).getAttribute('aria-disabled')==='false')await opt(b).click()
 await waitOffer(a,true);await waitOffer(b,true);await b.wait(p=>!p.job,'actual competing job ended');await a.wait(()=>produced(read()).length===1,'actual one finite physical portion')
 const first=read(),portion=produced(first)[0],until=first.store.forage[source.key];assert.equal(portion.count,1);assert.equal(portion.definitionId,source.definition);assert.equal(rootOf(first.store,portion).owner,expert);assert(until>first.t);assert.equal(first.players[expert].skills.nature.xp,3);assert.equal(first.players[novice].skills.nature.xp,0)
 await b.page.keyboard.press('Escape');await menu(b);assert.equal(await opt(b).getAttribute('aria-disabled'),'true');assert.match(await opt(b).textContent(),/Участок восстанавливается/);await b.shot('actual-nature-peer-depleted');await b.page.keyboard.press('Escape')
 await a.page.bringToFront();await menu(a);assert.match(await opt(a).textContent(),/Следующее пополнение/);await a.shot('actual-nature-expert-depleted');await a.page.keyboard.press('Escape')
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart()
 const [c,d]=await Promise.all([open('nature-expert-restart',expert),open('nature-novice-restart',novice)])
 await waitOffer(c,true);await waitOffer(d,true);assert.equal(read().store.forage[source.key],until);assert.equal(produced(read()).length,1);await menu(c);await c.shot('actual-nature-restart');await c.page.keyboard.press('Escape')
 // Natural server ticks only; the controlled pre-entry save placed us
 // within 900 ticks of the real seeded transition. No time mutation now.
 await d.wait((_,state)=>state.t>=until&&!state.insights?.forage?.reason,'actual real server cycle restored',70000)
 await waitOffer(c,false);await menu(d);assert.equal(await opt(d).getAttribute('aria-disabled'),'false');await d.shot('actual-nature-recovered');await opt(d).click()
 await d.wait(()=>produced(read()).length===2,'actual physically harvested next cycle');const final=read(),second=produced(final).find(v=>v.id!==portion.id);assert(second&&second.definitionId===source.definition&&second.source!==portion.source);assert.equal(rootOf(final.store,second).owner,novice);assert.equal(final.store.forage[source.key],until+source.period);assert(verify(final.store));await d.shot('actual-nature-second-harvest')
 console.log('ROTLINE_ACTUAL_NATURE_BROWSER '+JSON.stringify({cell:source.key,mask:source.mask,first:portion.id,second:second.id,initialTick:w.t,firstTick:first.t,until,finalTick:final.t,next:final.store.forage[source.key],expertXP:final.players[expert].skills.nature.xp,noviceXP:final.players[novice].skills.nature.xp,realRestart:true,naturalRecovery:true,peerDepleted:true,privateType:true,profiles:4}))
})
