/** Exact temporal binary representation of an existing numeric column patch.
 * No quantization or new baseline: XOR the IEEE-754 bytes against the exact
 * previously received value. Full vectors and structural fallback stay JSON.
 * Bounded, canonical base64 and row deltas are independently validated. */
type Value=number|null
export type NumericColumnPatch=[number,0,Value[]]|[number,1,Value[]]
export type XorColumnPatch=[number,0|1,string]
const maxRows=1024,maxColumns=64
const valid=(v:unknown):v is Value=>v===null||typeof v==='number'&&Number.isFinite(v)
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function base64Binary(text:unknown,maxBytes:number){
 if(typeof text!=='string'||!text.length||text.length%4||text.length>4*Math.ceil(maxBytes/3)||
  !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(text))return
 // Reject noncanonical padding bits (atob accepts alternate spellings).
 if(text.endsWith('==')&&(alphabet.indexOf(text[text.length-3])&15)||
    !text.endsWith('==')&&text.endsWith('=')&&(alphabet.indexOf(text[text.length-2])&3))return
 try{const data=atob(text);return data.length<=maxBytes?data:undefined}catch{return}
}
export function encodeColumnXor(patch:readonly NumericColumnPatch[],old:readonly (readonly Value[])[]):XorColumnPatch[]|undefined{
 if(patch.length>maxColumns||old.length>maxColumns)return
 const buf=new ArrayBuffer(16),bits=new DataView(buf),bytes=new Uint8Array(buf),result:XorColumnPatch[]=[]
 let last=-1
 for(const [index,mode,values] of patch){
  if(!Number.isSafeInteger(index)||index<=last||index>=old.length||mode!==0&&mode!==1)return
  last=index;const previous=old[index],n=previous.length,count=mode===0?values.length:values.length/2
  if(n>maxRows||!Number.isInteger(count)||!count||count>n||mode===0&&count!==n||mode===1&&count*2>=n)return
  const out=new Uint8Array(count*12);let size=0,prior=-1,changed=0
  for(let i=0;i<count;i++){
   const row=mode===0?i:values[i*2],value=mode===0?values[i]:values[i*2+1]
   if(typeof row!=='number'||!Number.isSafeInteger(row)||row<=prior||row>=n||!valid(value))return
   if(mode===1){const gap=row-prior-1;if(gap>=128){out[size++]=(gap&127)|128;out[size++]=gap>>>7}else out[size++]=gap}
   prior=row;const before=previous[row];if(!valid(before))return
   if(value===before){if(mode===1)return;out[size++]=2;continue}
   changed++
   if(value===null){out[size++]=0;continue}
   bits.setFloat64(8,value===0?0:value,false)
   if(before===null){out[size++]=1;out.set(bytes.subarray(8),size);size+=8;continue}
   bits.setFloat64(0,before===0?0:before,false)
   let a=0,b=7
   while(a<8&&(bytes[a]^bytes[a+8])===0)a++
   if(a===8)return // normalized JSON numbers cannot be unequal with identical bits
   while((bytes[b]^bytes[b+8])===0)b--
   out[size++]=32+(a<<3)+(b-a)
   for(let j=a;j<=b;j++)out[size++]=bytes[j]^bytes[j+8]
  }
  if(!changed||mode===0&&changed*2<n)return
  result.push([index,mode,btoa(String.fromCharCode(...out.subarray(0,size)))])
 }
 return result
}
/** Decode into ordinary exact column operations. The existing column reader
 * still validates identity, base, optional/required fields and detaches its
 * presentation; this codec never mutates prior numeric vectors or input. */
export function decodeColumnXor(raw:unknown,old:readonly (readonly Value[])[]):NumericColumnPatch[]|undefined{
 if(!Array.isArray(raw)||!raw.length||raw.length>maxColumns||old.length>maxColumns||raw.length>old.length)return
 const buf=new ArrayBuffer(8),bits=new DataView(buf),bytes=new Uint8Array(buf),result:NumericColumnPatch[]=[]
 let last=-1
 for(const row of raw){
  if(!Array.isArray(row)||row.length!==3)return
  const [index,mode,text]=row
  if(!Number.isSafeInteger(index)||index<=last||index>=old.length||mode!==0&&mode!==1)return
  last=index;const previous=old[index],n=previous.length
  if(!n||n>maxRows)return
  const data=base64Binary(text,n*12);if(!data)return
  let at=0,prior=-1,count=0,changed=0
  const values:Value[]=[]
  function value(before:Value):Value|undefined{
   if(at>=data!.length||!valid(before))return
   const tag=data!.charCodeAt(at++)
   if(tag===2)return before===0?0:before
   if(tag===0)return before===null?undefined:null
   if(tag===1){
    if(before!==null||at+8>data!.length)return
    for(let i=0;i<8;i++)bytes[i]=data!.charCodeAt(at++)
   }else{
    if(tag<32||tag>95||before===null)return
    const a=(tag-32)>>3,b=a+((tag-32)&7)
    if(b>=8||at+b-a+1>data!.length||!data!.charCodeAt(at)||!data!.charCodeAt(at+b-a))return
    bits.setFloat64(0,before===0?0:before,false)
    for(let i=a;i<=b;i++)bytes[i]^=data!.charCodeAt(at++)
   }
   const next=bits.getFloat64(0,false)
   if(!Number.isFinite(next)||Object.is(next,-0)||next===before)return
   return next
  }
  while(mode===0?count<n:at<data.length){
   let i=count
   if(mode===1){
    if(at>=data.length)return
    let gap=data.charCodeAt(at++)
    if(gap&128){
     if(at>=data.length)return
     const high=data.charCodeAt(at++);if(!high||high>7)return
     gap=(gap&127)|(high<<7)
    }
    i=prior+1+gap;if(i>=n||i<=prior)return;prior=i
   }
   const before=previous[i],next=value(before)
   if(next===undefined||mode===1&&next===before)return
   if(next!==before)changed++
   if(mode===1)values.push(i)
   values.push(next);count++
   if(count>n)return
  }
  if(at!==data.length||!changed||mode===0&&changed*2<n||mode===1&&count*2>=n)return
  result.push([index,mode,values])
 }
 return result
}
