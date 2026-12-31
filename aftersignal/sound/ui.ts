/** Original short non-musical mechanical interface cues. No recordings,
 * no per-frame/event-loop synthesis, no game/world packets. Two local voices
 * are explicitly reserved from the session's 32-source budget. */
export const uiStorage='rotline-ui-sound-off'
export const uiVoiceBudget=2
export type UiCue='tap'|'open'|'confirm'|'deny'
const shapes:Record<UiCue,readonly[number,number,number,number]>={
 tap:[.052,870,.13,.43],open:[.092,520,.17,.22],confirm:[.13,1050,.19,.15],deny:[.112,220,.15,.38]
}
export function uiSamples(kind:UiCue,rate:number){
 const [length,freq,body,noise]=shapes[kind],data=new Float32Array(Math.ceil(length*rate));let state=9719+freq,lp=0,phase=0
 for(let i=0;i<data.length;i++){
  const t=i/data.length;state=Math.imul(state,1664525)+1013904223>>>0;const white=state/2147483648-1
  lp+=.31*(white-lp);phase+=2*Math.PI*freq*(1-.18*t)/rate
  const env=Math.min(1,i/rate*900)*Math.exp(-t*7)*(1-t)
  data[i]=env*(body*Math.sin(phase)+noise*lp*.35)
 }
 return data
}
export function uiAudio(ac:AudioContext,enabled=true){
 const buffers=new Map<UiCue,AudioBuffer>(),voices=new Set<AudioBufferSourceNode>();let last=-Infinity
 function stop(){for(const source of voices)try{source.stop()}catch{}voices.clear()}
 function settings(on:boolean){if(!on)stop();enabled=on}
 function play(cue:UiCue){
  if(!enabled||ac.state!=='running'||voices.size>=uiVoiceBudget||ac.currentTime-last<.035)return false
  last=ac.currentTime
  let buffer=buffers.get(cue);if(!buffer){const data=uiSamples(cue,ac.sampleRate);buffer=ac.createBuffer(1,data.length,ac.sampleRate);buffer.copyToChannel(data,0);buffers.set(cue,buffer)}
  const source=ac.createBufferSource(),gain=ac.createGain();source.buffer=buffer;gain.gain.value=.18;source.connect(gain).connect(ac.destination);voices.add(source)
  source.onended=()=>{voices.delete(source);source.disconnect();gain.disconnect()};source.start();return true
 }
 return {play,settings,close:stop}
}
