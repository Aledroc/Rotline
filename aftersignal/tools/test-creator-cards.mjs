import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {playtest} from './playtest.mjs'
import {buildScene} from '../worldgen/loader.ts'
import {district} from '../sim.ts'
import {decodeProfile} from '../characters/creation.ts'
const key='55.79,49.12~city',world=district(key,buildScene(key));world.mobs=[]
const ids=[randomUUID(),randomUUID()]
const fit=async page=>{
 const bounds=await page.locator('#creator[open]').evaluate(el=>[el,el.querySelector('main'),el.querySelector('#editArea'),el.querySelector('#summary'),...el.querySelectorAll('header,.bar,.choice')].map(n=>[n.id||n.className||n.tagName,n.clientWidth,n.scrollWidth,n.clientHeight]))
 assert.ok(bounds.every(([,w,s,h])=>w>90&&s<=w+2&&h>25),JSON.stringify(bounds))
}
const tab=async (p,n)=>p.locator('#createNav button').nth(n).click()
await playtest({world,port:5293,production:true},async({open})=>{
 const a=await open('creator-cards-wide',ids[0],{enter:false}),b=await open('creator-cards-small',ids[1],{enter:false}),p=a.page,q=b.page
 await p.locator('#customize').click();await p.locator('#hero-name').fill('Нина Петрова');await p.locator('#hero-call').fill('Ключ');await p.locator('#look-top').selectOption('2');await p.locator('[data-color=topColor][data-index="3"]').click();await p.locator('#turnNext').click();await p.locator('[data-clip="1"]').click();await p.waitForTimeout(90);await fit(p);await a.shot('creator-1280-look')
 await tab(p,1);assert.equal(await p.locator('.jobChoice .creatorIcon').count(),12);await p.locator('[data-job=carpenter]').click();await fit(p);await a.shot('creator-1280-jobs')
 await tab(p,2);assert.equal(await p.locator('.skillChoice .creatorIcon').count(),18);assert.equal(await p.locator('.creatorBudget strong').textContent(),'0');await p.locator('[data-skill=endurance]').click();await p.locator('[data-skill=strength]').click();await fit(p);await a.shot('creator-1280-skills')
 await tab(p,3);assert.equal(await p.locator('.traitChoice').count(),8);assert.equal(await p.locator('.creatorBudget strong').textContent(),'2');await p.locator('[data-trait=calm]').click();assert.ok(await p.locator('#saveBuild').isDisabled());assert.equal(await p.locator('.creatorBudget strong').textContent(),'-1');await p.locator('[data-trait=nervous]').click();assert.match(await p.locator('#createInfo').textContent(),/Несовместимо/);await p.locator('[data-trait=chilly]').click();assert.equal(await p.locator('.creatorBudget strong').textContent(),'1');assert.ok(await p.locator('#saveBuild').isEnabled());await fit(p);await a.shot('creator-1280-traits')
 await p.locator('#shareBuild').click();const code=await p.locator('#profileCode').inputValue(),expected=decodeProfile(code);assert.equal(expected.role,'carpenter');assert.ok(expected.bonus.includes('strength'));assert.deepEqual(expected.traits,['calm','chilly']);await p.locator('#hideShare').click();await p.locator('#saveBuild').click()
 await q.setViewportSize({width:800,height:600});await q.locator('#customize').click();await q.locator('#shareBuild').click();await q.locator('#profileCode').fill(code);await q.locator('#loadBuild').click();await fit(q);await b.shot('creator-800-look');await tab(q,1);await fit(q);await b.shot('creator-800-jobs');await tab(q,3);await fit(q);await b.shot('creator-800-traits');await q.locator('.creatorSummaryLink').click();await q.locator('.creatorSummaryBack').waitFor();await b.shot('creator-800-kit');await q.locator('.creatorSummaryBack').click();await q.locator('#saveBuild').click()
 await a.enter();await b.enter();await a.wait((me,w)=>!!w.players[ids[1]]?.online,'двое вошли');assert.deepEqual(a.me.profile,expected);assert.deepEqual(b.me.profile,expected);assert.equal(a.me.bag.tools_01,1);assert.equal(b.me.bag.tools_01,1);assert.equal(a.me.carry.comfortG,19000)
 console.log('Creator GUI: original atlas on 12 professions / 18 skills / 8 traits; true budgets incl. invalid and incompatible choices, build code imports, actual game profiles and kit agree; 1280×720 and 800×600 fit.')
})
