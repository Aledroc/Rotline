import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {crowdFixture,crowdMetrics} from '../tests/crowd-fixture.ts'
import {playtest} from './playtest.mjs'
const {world,id,bodies,cell}=crowdFixture(randomUUID()),uids=bodies.map(m=>m.uid)
await playtest({world,port:5374,production:true,viewport:{width:1600,height:900}},async({open,read})=>{
 const v=await open('crowd-spacing',id),page=v.page
 const actors=()=>v.world?.mobs.filter(m=>uids.includes(m.uid))??[]
 await v.wait(()=>actors().length===12,'twelve actual persistent group members')
 const first=crowdMetrics(actors());await v.shot('crowd-initial')
 const coach=page.locator('#trainingSkip');if(await coach.isVisible())await coach.click()
 await v.wait(()=>actors().length===12&&crowdMetrics(actors()).close<=6&&crowdMetrics(actors()).spread>1.8&&crowdMetrics(actors()).left>955,'spread naturally while still reaching original sound',10000)
 const after=crowdMetrics(actors());await v.shot('crowd-spread')
 const saved=read();assert.equal(saved.population.groups[cell].budget,12)
 assert.ok(actors().every(m=>!('crowd' in m)&&!('sight' in m)&&!('heard' in m)))
 console.log('Actual Chromium initial close pairs '+first.close+' and spread '+first.spread.toFixed(2)+'m; later '+after.close+' and '+after.spread.toFixed(2)+'m, all 12 independent bodies preserved, no private state in frame.')
})
