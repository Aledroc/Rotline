// One pending browser frame, even when several snapshots or UI events arrive.
export function frameQueue(paint:()=>void,request=requestAnimationFrame,cancel=cancelAnimationFrame){
 let pending:number|undefined
 return {
  invalidate(){
   if(pending!==undefined)return
   pending=request(()=>{
    pending=undefined
    paint()
   })
  },
  reset(){
   if(pending!==undefined)cancel(pending)
   pending=undefined
  }
 }
}
