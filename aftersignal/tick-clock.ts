// Keep a fixed cadence across timer jitter. Drop backlog after a stall.
export function nextTick(deadline:number,finished:number,period:number){
 return Math.max(deadline+period,finished+period/2)
}
