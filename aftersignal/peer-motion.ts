import type {World,Point} from './sim.ts'

type Sample=Point & {time:number,tick:number,life:number,level:number,deck:number}
export class PeerMotion {
 private tracks=new Map<string,Sample[]>()
 clear(){this.tracks.clear()}
 receive(key:string,actor:World['players'][string],tick:number,time:number){
  const {x,y,level,track,vital}=actor
  const sample={x,y,tick,time,life:vital.life,level:level??0,deck:track?.deck??0}
  const history=this.tracks.get(key)??[],last=history.at(-1)
  if(last&&(last.life!==sample.life||last.level!==sample.level||last.deck!==sample.deck||
   tick<=last.tick||tick-last.tick>3||time-last.time>150||
   Math.hypot(x-last.x,y-last.y)>.4*(tick-last.tick)))history.length=0
  history.push(sample)
  if(history.length>6)history.shift()
  this.tracks.set(key,history)
 }
 retain(keys:Set<string>){
  for(const key of this.tracks.keys())if(!keys.has(key))this.tracks.delete(key)
 }
 at(key:string,now:number){
  const history=this.tracks.get(key)
  if(!history)return
  const time=now-100
  for(let i=1;i<history.length;i++){
   const a=history[i-1],b=history[i]
   if(b.time<=time)continue
   const f=Math.max(0,(time-a.time)/(b.time-a.time))
   return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f}
  }
  return history.at(-1)
 }
 moving(now:number){
  for(const history of this.tracks.values()){
   for(let i=1;i<history.length;i++){
    const a=history[i-1],b=history[i]
    if(b.time>now-100&&(a.x!==b.x||a.y!==b.y))return true
   }
  }
  return false
 }
}
