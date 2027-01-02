import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {playtest} from './playtest.mjs'
import {windowPeekFixture,ids} from '../tests/window-peek-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
const variant=process.env.ROTLINE_WINDOW_VARIANT??'after',after=variant==='after'
const {world,scene,route}=windowPeekFixture(undefined,process.env.WINDOW_PICK?JSON.parse(readFileSync(process.env.WINDOW_PICK,'utf8')):undefined)
await playtest({world,port:5494,production:true},async({open,read})=>{
 const a=await open('q13-window-viewer',ids[0]),b=await open('q13-window-peer',ids[1]),page=a.page,kb=page.keyboard
 await a.wait((m,w)=>distance(m,route.start)<.015&&w.players[ids[1]]?.online,'actual same saved real window and peer');await page.bringToFront();await page.mouse.move(640,350);for(let n=0;n<7;n++)await page.mouse.wheel(0,-100);await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 const start={x:a.me.x,y:a.me.y,level:a.me.level??0}
 for(let i=0;i<route.quarter;i++)await kb.press('x')
 async function sample(name,expected){
  await page.evaluate(()=>performance.clearMarks('rotline.windowPeek'));const n=a.frames;await a.wait(()=>a.frames>=n+4,'real fresh native frames '+name)
  if(expected)await page.waitForFunction(id=>performance.getEntriesByName('rotline.windowPeek').some(e=>e.detail.pane===id&&e.detail.area>=20),route.pane.id)
  const rows=await page.evaluate(()=>performance.getEntriesByName('rotline.windowPeek').map(e=>e.detail));assert.equal(rows.some(r=>r.pane===route.pane.id&&r.area>=20),expected,'actual projected native window sector '+name+' '+JSON.stringify(rows));await a.shot('actual-q13-window-'+variant+'-'+name);return {frames:a.frames-n,rows:rows.slice(0,4)}
 }
 const first=await sample('visible',after)
 await kb.press('x');await kb.press('x');const opposite=await sample('opposite',false);await kb.press('q');await kb.press('q')
 const returned=await sample('restored',after);assert(distance(a.me,start)<.015)
 let covered
 if(after){
  // Genuine existing physical curtain item, existing native inventory
  // primary operation only. No injected door/visibility state.
  await kb.press('i');await page.locator('#kitList .line').first().waitFor();await page.locator('[data-rail="0"]').click();const row=page.locator('#kitList [data-id="'+route.curtain+'"]');await row.click({button:'right'});const primary=page.locator('#itemContext [data-item-action="primary"]');await primary.waitFor();assert.equal(await primary.getAttribute('aria-disabled'),'false');assert.match(await primary.textContent(),/штор/i)
  const n=a.receipts.length;await primary.click()
  // Existing context policy opens the inspector for this complex use;
  // explicitly confirm the real timed action, do not bypass it.
  const confirm=page.locator('#kitInspector #kitUse:enabled');await confirm.waitFor();assert.match(await confirm.textContent(),/штор/i);await a.shot('actual-q13-window-curtain-confirm');await confirm.click()
  await a.wait((_,w)=>a.receipts.length>n&&w.geo.changes[route.pane.id]?.curtain,'actual curtain installed');assert.equal(a.receipts.at(-1).code,'OK');assert(!read().store.items[route.curtain]);await b.wait((_,w)=>w.geo.changes[route.pane.id]?.curtain,'actual peer observes same physical curtain')
  await kb.press('Escape');if(await page.locator('#kit').isVisible())await kb.press('Escape');await page.locator('#kit').waitFor({state:'hidden'})
  covered=await sample('curtain',false);assert(distance(a.me,start)<.015)
 }
 console.log('ROTLINE_Q13_WINDOW_NATIVE '+JSON.stringify({variant,region:world.region,plan:route.plan.id,pane:route.pane.id,room:route.view.room,start,quarter:route.quarter,first,opposite,returned,covered,physicalCurtain:after,peerActual:true}))
})
