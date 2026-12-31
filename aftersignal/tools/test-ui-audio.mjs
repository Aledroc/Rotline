import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {carrying} from '../inventory/actors.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[];const hero=world.players[id]=spawnHero(world,'mechanic');hero.water=45;const s=initialize(world),drink=carrying(s,id,'drink_01');assert.ok(drink)
await playtest({world,port:5295},async({open})=>{
 const v=await open('ui-sound',id,{beforeGoto:async page=>page.addInitScript(()=>{
  const start=AudioBufferSourceNode.prototype.start;globalThis.uiProof=[]
  AudioBufferSourceNode.prototype.start=function(...args){
   if(this.buffer&&this.buffer.duration<.145){const ac=this.context,analyser=ac.createAnalyser(),record={length:this.buffer.duration,rms:0};analyser.fftSize=256;this.connect(analyser);globalThis.uiProof.push(record);const data=new Float32Array(analyser.fftSize),timer=setInterval(()=>{analyser.getFloatTimeDomainData(data);record.rms=Math.max(record.rms,Math.sqrt(data.reduce((s,n)=>s+n*n,0)/data.length))},7);this.addEventListener('ended',()=>{clearInterval(timer);analyser.disconnect()},{once:true})}return start.apply(this,args)
  }
 })});const page=v.page;await page.bringToFront();await page.waitForTimeout(120)
 const count=()=>page.evaluate(()=>globalThis.uiProof.length),next=async n=>page.waitForFunction(n=>globalThis.uiProof.slice(n).some(q=>q.rms>0),n)
 let n=await count();await page.keyboard.press('F1');await page.locator('#controlsWindow').waitFor();await next(n);await page.locator('#closeControls').click();await page.waitForTimeout(80)
 n=await count();await page.keyboard.press('i');await v.wait(()=>!!v.inventory,'actual inventory');await next(n);await page.locator('#kitList [data-id="'+drink.id+'"]').click();await page.waitForTimeout(80);n=await count();const receipts=v.receipts.length;await page.locator('#kitUse').click();await v.wait(()=>v.receipts.length>receipts,'actual drink receipt');assert.equal(v.receipts.at(-1).code,'OK');await page.waitForFunction(n=>globalThis.uiProof.slice(n).some(q=>q.length>.12&&q.rms>0),n);await page.keyboard.press('Escape')
 await page.keyboard.press('F4');await page.locator('#uiSoundMute').check();await page.locator('#ambienceClose').click();await page.waitForTimeout(180);n=await count();await page.keyboard.press('F1');await page.locator('#controlsWindow').waitFor();await page.locator('#closeControls').click();await page.waitForTimeout(300);assert.equal(await count(),n,'muted UI starts no cue sources')
 assert.equal(await page.evaluate(()=>localStorage.getItem('rotline-ui-sound-off')),'1');await page.keyboard.press('F4');assert.ok(await page.locator('#uiSoundMute').isChecked());await v.shot('ui-sound-mute');console.log('Real WebAudio UI: keyboard modal, button click, authoritative receipt nonzero signal, dedicated mute stops sources and persists; no new world event')
})
