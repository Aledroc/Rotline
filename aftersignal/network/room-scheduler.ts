import {setImmediate as yieldIO} from 'node:timers/promises'

type Room={step():void,load():{clients:number,mobs:number}}
type Report=(rooms:number,clients:number,mobs:number,cpuMs:number,elapsedMs:number)=>void
/** Each live room takes one atomic step per batch; release the event loop
 * between rooms, never halfway through a world's state transition. Coalesce
 * a busy timer pulse into one pending batch rather than accumulate catch-up. */
export function roomScheduler(rooms:Map<string,Room>,report?:Report,yieldTurn:()=>Promise<unknown>=yieldIO,clock=()=>performance.now()){
 let running=false,pending=false,closed=false
 async function run(){
  if(closed)return
  if(running){pending=true;return}
  running=true
  try{
   do{
    pending=false
    const started=clock(),batch=[...rooms],loads={clients:0,mobs:0};let cpuMs=0,stepped=0
    for(let i=0;i<batch.length;i++){
     if(closed)break
     const [key,room]=batch[i]
     if(i)await yieldTurn()
     if(closed||rooms.get(key)!==room)continue
     const at=clock();room.step();cpuMs+=clock()-at;stepped++
     if(report){const n=room.load();loads.clients+=n.clients;loads.mobs+=n.mobs}
    }
    if(report&&stepped&&!closed)report(stepped,loads.clients,loads.mobs,cpuMs,clock()-started)
    if(pending&&!closed)await yieldTurn()
   }while(pending&&!closed)
  }finally{running=false;pending=false}
 }
 return {pulse:run,close(){closed=true;pending=false}}
}
