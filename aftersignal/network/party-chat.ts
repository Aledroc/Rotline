/** Shared plain-text rules and disposable presentation history. No stored
 * message, authority, invitation key or world snapshot belongs here. */
export const partyChatLimit=160,partyChatRows=20,partyChatRate=3,partyChatWindowMs=2000
// C0/C1, lone UTF-16 units, multiline separators and direction-control
// characters are not chat content. Legitimate joined emoji/scripts remain.
const controls=/[\p{Cc}\p{Cs}\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u
export function partyChatText(raw:unknown):string|undefined{
 if(typeof raw!=='string'||raw.length>partyChatLimit*2||controls.test(raw))return
 const text=raw.trim();if(!text||![...text].some(c=>!/[\p{White_Space}\p{Cf}]/u.test(c))||[...text].length>partyChatLimit)return
 return text
}
export const validChatChannel=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{24}$/.test(v)
export type PartyChatRead={channel:string,seq:number,from:string,call:string,text:string}
export function validPartyChat(v:unknown):v is PartyChatRead{
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const q=v as PartyChatRead
 return validChatChannel(q.channel)&&Number.isSafeInteger(q.seq)&&q.seq>0&&typeof q.from==='string'&&/^[a-f0-9-]{36}$/.test(q.from)&&typeof q.call==='string'&&q.call.length<=256&&typeof q.text==='string'&&partyChatText(q.text)===q.text
}
export function partyChatHistory(){
 let channel:string|undefined,last=0,rows:PartyChatRead[]=[]
 const reset=(next?:string)=>{channel=validChatChannel(next)?next:undefined;last=0;rows=[]}
 return {reset,channel:()=>channel,rows:()=>rows.slice(),join(next:unknown){if(!validChatChannel(next)){reset();return false}if(channel!==next)reset(next);return true},receive(value:unknown){
  if(!validPartyChat(value)||!channel||value.channel!==channel||value.seq<=last)return
  last=value.seq;rows.push(value);if(rows.length>partyChatRows)rows.shift();return value
 }}
}
