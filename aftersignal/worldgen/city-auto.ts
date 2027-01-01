import type {CityView} from './city-tiles.ts'
export const cityAutoZoom=16,cityAutoIdleMs=650
/** Schedule only from real user interactions, never initial show, resize or
 * returning from a district. The latest settled high-zoom view wins. */
export function settledCity(run:(view:CityView)=>void,delay=cityAutoIdleMs,clock={set:(fn:()=>void,ms:number)=>window.setTimeout(fn,ms),clear:(id:number)=>window.clearTimeout(id)}){
 let timer:number|undefined,generation=0
 function cancel(){generation++;if(timer!==undefined){clock.clear(timer);timer=undefined}}
 function change(view:CityView){
  cancel();if(view.zoom<cityAutoZoom)return
  const g=generation,snapshot:CityView={zoom:view.zoom,point:[...view.point]}
  timer=clock.set(()=>{if(g!==generation)return;timer=undefined;run(snapshot)},delay)
 }
 return {cancel,change}
}
