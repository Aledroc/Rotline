export const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
export function tag<K extends keyof HTMLElementTagNameMap>(type:K,text='',cls=''){
 const e=document.createElement(type)
 if(cls)e.className=cls
 e.textContent=text
 return e
}
export function btn(label:string,fn:()=>void,cls=''){
 const b=tag('button',label,cls)
 b.type='button';b.onclick=fn
 return b
}
export const selected=(b:HTMLElement,on:boolean)=>b.setAttribute('aria-pressed',String(on))
export const fmt=(n:number,digits=2)=>Number(n.toFixed(digits)).toString().replace('.',',')
