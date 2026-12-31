import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {baseProfile} from '../characters/creation.ts'
import {practice} from '../characters/growth.ts'
import {initialize} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {wound} from '../survival/trauma.ts'
import {playtest} from './playtest.mjs'
// Actual existing wound/care and specialization authority, only GUI layout
// is under test. Seed a valid later-level profile to expose a real branch.
const world=district('training',buildScene('training')),ids=[randomUUID(),randomUUID()];world.mobs=[]
for(const [i,id] of ids.entries()){const profile=baseProfile(i?'medic':'mechanic',i);world.players[id]=spawnHero(world,profile.role,0,profile)}
const a=world.players[ids[0]],b=world.players[ids[1]];Object.assign(b,{x:a.x+.36,y:a.y,level:a.level});initialize(world,'ui-medical-and-journal')
wound(world,ids[0],3,7,'cut');wound(world,ids[0],1,9,'graze');Object.assign(a,{water:24,food:45,energy:60,alertness:55,panic:30});a.vital.wet=55;a.vital.cold=32
Object.assign(a.skills.mechanics,{level:6,xp:120,perks:[0,1]});practice(world,ids[0],{skill:'mechanics',op:'restore',object:'fixture-repaired-node',source:'Обслужен узел фургона',kind:'expert'});practice(world,ids[0],{skill:'building',op:'finish',object:'fixture-storage',source:'Собрана полка'});a.book.lessons=1
const dressing=grant(world,ids[1],'med_01')
async function fit(page,dialog){
 const r=await page.locator(dialog+'[open]').evaluate(el=>[el,el.querySelector('main'),...el.querySelectorAll('main>div,.bar,header')].filter(n=>!n.hidden&&n.getClientRects().length).map(n=>[n.id||n.className||n.tagName,n.clientWidth,n.scrollWidth,n.clientHeight]))
 assert.ok(r.every(([,w,s,h])=>w>100&&s<=w+2&&h>25),JSON.stringify(r))
}
async function health(view){await view.page.bringToFront();await view.page.keyboard.press('h');await view.page.locator('#health[open] #bodyZone').waitFor();assert.equal(await view.page.locator('#bodyArt g[data-zone]').count(),12)}
await playtest({world,port:5292,production:true},async({open,read})=>{
 const p=await open('medical-ui-patient',ids[0]),q=await open('medical-ui-helper',ids[1]);await health(p)
 await p.page.locator('#bodyArt g[data-zone="3"]').click();await p.page.locator('#localCare h3',{hasText:'Правое предплечье'}).waitFor();assert.equal(await p.page.locator('.diagnosticMetrics [role=meter]').count(),3)
 await p.page.keyboard.press('x');await p.page.locator('#localCare h3',{hasText:'Левое плечо'}).waitFor();await p.page.keyboard.press('q');await p.page.locator('#localCare h3',{hasText:'Правое предплечье'}).waitFor();await fit(p.page,'#health');await p.shot('health-1280')
 await p.page.setViewportSize({width:800,height:600});await fit(p.page,'#health');await p.shot('health-800');await p.page.locator('#healthStats').click();await p.page.locator('#conditionList').scrollIntoViewIfNeeded();await p.shot('health-800-condition')
 await health(q);await q.page.locator('[data-patient="'+ids[0]+'"]').click();await q.page.locator('#patients [data-patient="'+ids[0]+'"][aria-pressed="true"]').waitFor();await q.page.locator('#bodyArt g[data-zone="3"]').click();await q.page.locator('#localCare h3',{hasText:'Правое предплечье'}).waitFor();await q.page.setViewportSize({width:800,height:600});await q.shot('health-800-helper');const beforeBandages=read().players[ids[1]].bag.med_01;await q.page.locator('[data-op=treat]').filter({hasText:'Бинт'}).first().click();await p.wait(me=>me.body[3].bandaged,'actual old aid action');assert.equal(read().players[ids[1]].bag.med_01,beforeBandages-1);await q.page.keyboard.press('Escape')
 await p.page.bringToFront();await p.page.keyboard.press('Escape');await p.page.setViewportSize({width:1280,height:720});await p.page.keyboard.press('j');await p.page.locator('#career[open] #skillList button').first().waitFor()
 assert.equal(await p.page.locator('#skillList button[data-key]').count(),18);await p.page.locator('#skillList [data-key="mechanics"]').click();assert.equal(await p.page.locator('.branchTier').count(),5);assert.equal(await p.page.locator('.perk[data-tier="6"]').count(),2);assert.equal(await p.page.locator('.chosenBranch').count(),2);await fit(p.page,'#career');await p.shot('career-1280');await p.page.locator('#careerPractice').click();await p.page.locator('#experience .mentorCard').waitFor();assert.equal(await p.page.locator('#specialization').isVisible(),false);await p.shot('career-practice');await p.page.locator('#careerSkills').click();await p.page.locator('#specialization').waitFor()
 await p.page.setViewportSize({width:800,height:600});await fit(p.page,'#career');await p.shot('career-800');await p.page.locator('.jumpBranch').click();await p.shot('career-800-choice');await p.page.locator('.perk[data-tier="6"][data-option="1"]').focus();await p.page.keyboard.press('Enter')
 await p.page.getByRole('heading',{name:'Балансировка',exact:true}).waitFor();assert.deepEqual(read().players[ids[0]].skills.mechanics.perks,[0,1,1]);await p.shot('career-800-chosen');await p.page.keyboard.press('ArrowDown');await p.page.locator('#skillList [data-key="driving"][aria-pressed="true"]').waitFor();await p.page.keyboard.press('ArrowUp');await p.page.locator('#skillList [data-key="mechanics"][aria-pressed="true"]').waitFor();await p.page.keyboard.press('Escape');assert.ok(!await p.page.locator('#career').isVisible())
 console.log('Actual game GUI: 12 real zones, Q/X navigation, real bandage consumed by helper, 18 real skills, 5 actual specialization tiers, keyboard tier choice persisted and skill navigation; 1280x720 and 800x600 without horizontal overflow or console errors.')
})
