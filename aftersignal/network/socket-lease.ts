/** Native ws control frames, one bounded lease per transport.
 * No game input, snapshot, save or authentication schema changes. */
import {WebSocket,type WebSocketServer} from 'ws'
export type LeaseOptions={probeMs:number,timeoutMs:number}
export const defaultLease:LeaseOptions={probeMs:2500,timeoutMs:7500}
export function leaseOptions(probe=defaultLease.probeMs,timeout=defaultLease.timeoutMs):LeaseOptions{
 if(!Number.isSafeInteger(probe)||probe<250||probe>60000||
    !Number.isSafeInteger(timeout)||timeout<2*probe||timeout>180000)
  throw Error('Invalid WebSocket lease interval/timeout')
 return {probeMs:probe,timeoutMs:timeout}
}
export type LeaseDecision={kind:'wait'}|{kind:'probe',payload:string}|{kind:'expire'}
/** Monotonic time is external so delayed event loops and stale pongs are testable. */
export class PongLease{
 private sequence=0
 private pending?:{at:number,payload:string}
 private next:number
 private readonly timing:LeaseOptions
 constructor(now:number,timing:LeaseOptions){this.timing=timing;this.next=now+timing.probeMs}
 sweep(now:number,resumed=false):LeaseDecision{
  if(resumed){this.pending=undefined;this.next=now}
  if(this.pending)return now-this.pending.at>=this.timing.timeoutMs?{kind:'expire'}:{kind:'wait'}
  if(now<this.next)return {kind:'wait'}
  const payload=(++this.sequence).toString(36)
  this.pending={at:now,payload}
  return {kind:'probe',payload}
 }
 pong(payload:string,now:number){
  if(this.pending?.payload!==payload)return false
  this.pending=undefined
  this.next=now+this.timing.probeMs
  return true
 }
}
/** Use the existing ws library's RFC6455 ping/pong + terminate. Browsers
 * respond to control frames even when their JS heartbeats are throttled.
 * Closing the transport invokes Rotline's one existing disconnect/save path. */
export function installSocketLeases(server:WebSocketServer,timing=defaultLease){
 const live=new Map<WebSocket,{lease:PongLease,closingAt?:number}>()
 const sweepMs=Math.min(1000,timing.probeMs)
 let lastSweep=performance.now()
 const attach=(socket:WebSocket)=>{
  const state={lease:new PongLease(performance.now(),timing)}
  live.set(socket,state)
  socket.on('pong',data=>state.lease.pong(data.toString(),performance.now()))
  socket.once('close',()=>live.delete(socket))
  // Invalid transport/network failure must also reach the ordinary close handler.
  socket.on('error',()=>{if(socket.readyState!==WebSocket.CLOSED)socket.terminate()})
 }
 server.on('connection',attach)
 const timer=setInterval(()=>{
  const now=performance.now()
  // A stalled server cannot judge whether a queued pong was late. Give the
  // clients a fresh nonce and a full grace interval after resuming the loop.
  const resumed=now-lastSweep>Math.max(timing.probeMs,sweepMs*3)
  lastSweep=now
  for(const [socket,state] of live){
   if(socket.readyState===WebSocket.CLOSED){live.delete(socket);continue}
   if(socket.readyState!==WebSocket.OPEN){
    if(resumed||state.closingAt===undefined)state.closingAt=now
    else if(now-state.closingAt>=timing.timeoutMs)socket.terminate()
    continue
   }
   const next=state.lease.sweep(now,resumed)
   if(next.kind==='expire'){socket.terminate();continue}
   if(next.kind==='probe')socket.ping(next.payload,false,error=>{if(error&&socket.readyState!==WebSocket.CLOSED)socket.terminate()})
  }
 },sweepMs)
 timer.unref()
 server.once('close',()=>{clearInterval(timer);live.clear()})
}
