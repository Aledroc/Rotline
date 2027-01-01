/** One preview request per map dialog, not one per retry click. Abandon
 * stale responses without changing the selected world or its server snapshot. */
export type PreviewRequest={key:string,signal:AbortSignal,timedOut:boolean}
export function previewRequests(timeoutMs=65000){
 let active:{request:PreviewRequest,controller:AbortController,timer:ReturnType<typeof setTimeout>}|undefined
 function cancel(){
  if(!active)return
  const previous=active;active=undefined
  clearTimeout(previous.timer);previous.controller.abort()
 }
 function begin(key:string,budget=timeoutMs):PreviewRequest|undefined{
  if(active?.request.key===key&&!active.request.signal.aborted)return
  cancel()
  const controller=new AbortController(),request={key,signal:controller.signal,timedOut:false}
  const timer=setTimeout(()=>{request.timedOut=true;controller.abort()},budget)
  active={request,controller,timer}
  return request
 }
 function finish(request:PreviewRequest){
  if(active?.request!==request)return
  clearTimeout(active.timer);active=undefined
 }
 return {begin,cancel,finish,current:(request:PreviewRequest)=>active?.request===request}
}
