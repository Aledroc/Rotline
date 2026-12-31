import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {conditions} from '../survival/conditions.ts'
import {planAt} from '../worldgen/scene.ts'
import {playtest} from './playtest.mjs'
const key='51.5,-0.13~island',scene=buildScene(key),w=district(key,scene),ids=[randomUUID(),randomUUID()];w.mobs=[]
const p=w.players[ids[0]]=spawnHero(w,'mechanic'),q=w.players[ids[1]]=spawnHero(w,'mechanic',1)
p.vital.heat=q.vital.heat=57;p.water=q.water=100
assert.ok(conditions(w).tempC>30)
const base=w.sites[0].outside
let outdoor
for(let r=1;r<5&&!outdoor;r++)for(let n=0;n<16;n++){const pos={x:base.x+Math.cos(n*Math.PI/8)*r,y:base.y+Math.sin(n*Math.PI/8)*r,level:0};if(clear(w,pos)&&!planAt(scene,pos)){outdoor=pos;break}}
assert.ok(outdoor);Object.assign(p,outdoor);assert.ok(planAt(scene,q))
await playtest({world:w,port:5382,production:true},async({open,read,restart})=>{
 const a=await open('island-heat',ids[0]),b=await open('island-shade',ids[1],{large:true})
 await a.page.bringToFront();await a.page.locator('[data-moodle=hot]').waitFor();await a.page.locator('[data-moodle=hot]').hover();await a.shot('island-overheat')
 await a.page.locator('[data-moodle=hot]').click();await a.page.locator('#health[open][data-health-tab=stats]').waitFor();await a.page.locator('#conditionList').getByText('Перегрев',{exact:true}).waitFor();await a.page.waitForTimeout(100);assert.ok(await a.page.locator('[data-reading=Перегрев]').evaluate(el=>{const a=el.getBoundingClientRect(),b=document.getElementById('conditionColumn').getBoundingClientRect();return a.top>=b.top-1&&a.bottom<=b.bottom+1}));await a.shot('overheat-health')
 await a.page.keyboard.press('Escape')
 await a.wait(p=>p.vital.heat>57.03,'heat accumulates in actual hot biome')
 await b.wait(p=>p.vital.heat<56.99,'shelter reduces heat in same world')
 const prior=read().players[ids[0]].vital.heat;assert.ok(prior>57)
 await Promise.all([a.page,b.page].map(x=>x.goto('about:blank')));await restart()
 const sw=await open('heat-restored',ids[0]);await sw.wait(p=>p.vital.heat>=prior-.01,'saved heat retained')
 console.log('Actual sunny island '+conditions(w).tempC.toFixed(1)+'° game weather, exposed heat '+prior.toFixed(2)+'; shelter recovered, real moodle/health/restore.')
})
