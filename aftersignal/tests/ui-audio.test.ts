import test from 'node:test'
import assert from 'node:assert/strict'
import {uiSamples,uiAudio,uiVoiceBudget,type UiCue} from '../sound/ui.ts'
test('Distinct bounded interface cues, native two-voice cap and immediate mute',()=>{
 const cues:UiCue[]=['tap','open','confirm','deny'];const signatures=new Set<string>()
 for(const c of cues){const d=uiSamples(c,48000);assert.ok(d.length>0&&d.length<=.14*48000);assert.ok(d.every(Number.isFinite));const peak=d.reduce((m,x)=>Math.max(m,Math.abs(x)),0);assert.ok(peak>.02&&peak<.5);signatures.add(JSON.stringify([...d.slice(20,40)]))}assert.equal(signatures.size,4)
 const sources:any[]=[];let buffers=0;const ac={state:'running',currentTime:0,sampleRate:48000,createBuffer(){buffers++;return{copyToChannel(){}}},createGain(){return{gain:{value:0},connect(){return this},disconnect(){}}},createBufferSource(){let s:any={buffer:null,connect(n:any){return n},disconnect(){},start(){sources.push(s)},stop(){s.stopped=true}};return s}} as unknown as AudioContext
 const ui=uiAudio(ac);assert.ok(ui.play('tap'));(ac as any).currentTime=.06;assert.ok(ui.play('confirm'));(ac as any).currentTime=.12;assert.equal(ui.play('deny'),false);assert.equal(sources.length,uiVoiceBudget);ui.settings(false);assert.ok(sources.every(s=>s.stopped));assert.equal(ui.play('tap'),false);ui.settings(true);(ac as any).currentTime=.18;assert.ok(ui.play('tap'));assert.equal(buffers,2)
})
