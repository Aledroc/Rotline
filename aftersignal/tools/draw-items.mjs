// Original 64-unit vector drawings. Two output units per design unit.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {catalog} from '../inventory/catalog.ts'

const ink='#1c2b31',dark='#303e46',steel='#63727a',rim='#a6b6b8',white='#e1e2ca',amber='#e4a044',sun='#ffe2a0'
const red='#b4443f',rust='#955538',wood='#b99267',green='#53694b',sage='#90965d',mint='#84bdb3',blue='#538494'
const colors=[amber,green,mint,rust,red,blue,sage,steel,wood,'#bd8e66','#895e62','#61908b','#d3ac69','#61715a','#b47648','#946848']
const P=(path,fill,edge=ink,weight=1.6)=>'<path d="'+path+'" stroke="'+edge+'" stroke-width="'+weight+'" fill="'+fill+'"/>'
const L=(path,edge=ink,weight=1.3)=>P(path,'none',edge,weight)
const F=(path,fill)=>P(path,fill,'none',0)
const R=(x,y,w,h,r,fill,edge=ink,sw=1.8)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+edge+'" stroke-width="'+sw+'"/>'
const C=(x,y,r,fill,edge=ink,sw=1.5)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+edge+'" stroke-width="'+sw+'"/>'
const G=(transform,body)=>'<g transform="'+transform+'">'+body+'</g>'
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const three=(shape,mat,detail)=>[shape,mat,detail]
const bands=(x,y,w,h,color)=>F('M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'z',color)
const medic=(x,y,k=1)=>G('translate('+x+' '+y+') scale('+k+')',F('M-7 -7H-2V7H-7ZM2 -7H7V7H2Z',white))
// Folded photovoltaic suitcase, matched to the actual six-by-four native
// deployed panel (one three-by-four half visible), metal perimeter, hinges
// and transport handle. Same blue-grey cell palette as solar-art.ts.
function solarModule(){
 return three(
  R(11,12,44,45,2,'#50605a',ink,2.2)+P('M21 13V8L24 5H40L43 8V13H38V10H26V13Z',steel,ink,1.8)+R(7,15,45,40,2,'#899d99',ink,2.4),
  R(10,18,39,34,1,'#243b43',ink,1.1)+repeat(12,i=>R(11+(i%3)*12.6,19+Math.floor(i/3)*8.15,11.8,7.35,.45,['#284953','#315663','#2c4f60'][(Math.floor(i/3)+i%3)%3],ink,.6))+L('M9 17H48M9 52H48',rim,1),
  repeat(12,i=>L('M'+(12+(i%3)*12.6)+' '+(20.3+Math.floor(i/3)*8.15)+'h9.5','#798f9c',.48))+R(51,21,5,9,.7,dark,ink,1)+R(51,41,5,9,.7,dark,ink,1)+L('M54 31V39M25 7H39',rim,.85)
 )
}
// Portable manual filter with recognizable real pump silhouette, detachable
// hose and outlet. The cartridge below shares its head/gasket material.
function waterFilter(){
 return three(
  L('M25 49Q8 51 9 38V32',ink,5.5)+L('M42 25Q56 24 56 34V36',ink,5)+R(23,19,21,38,4,'#537983',ink,2.2)+R(21,19,25,8,2,dark,ink,1.9)+R(29,9,8,12,1,steel,ink,1.4)+R(21,5,24,7,2,dark,ink,1.8),
  L('M25 49Q8 51 9 38V32',steel,2.8)+L('M42 25Q56 24 56 34V36',rim,2.3)+R(26,28,15,18,1,'#85a9a7',ink,1.1)+L('M28 30V43M33 30V43M38 30V43','#426260',1.25)+R(23,48,21,6,1,'#315663',ink,1.1)+L('M22 22H44M23 7H43',rim,.9),
  R(6,27,6,10,1,'#63727a',ink,1.2)+L('M7 29H11M7 32H11M7 35H11',ink,.65)+R(53,34,6,5,1,'#899d99',ink,1)+C(38,51,1.8,mint,ink,.8)+L('M25 28V46','#bdd4c6',1.2)
 )
}
function waterCartridge(){
 return three(
  P('M21 15Q21 10 32 10Q43 10 43 15L43 51Q43 57 32 57Q21 57 21 51Z','#d4d7c9',ink,2.2)+P('M19 48H45V53Q45 57 32 59Q19 57 19 53Z','#315663',ink,1.8),
  P('M20 17Q20 11 32 11Q44 11 44 17V21Q32 26 20 21Z','#637b7d',ink,1.3)+P('M20 17Q32 22 44 17', '#899d99',ink,1.0)+P('M25 15Q25 12 32 12Q39 12 39 15Q39 18 32 18Q25 18 25 15Z',ink,'#a6b6b8',1)+repeat(7,i=>L('M'+(23+i*3)+' 24V47','#899d99',1.15))+L('M23 23V45','#f1e8c9',1.2),
  L('M21 21Q32 26 43 21M21 47Q32 51 43 47',dark,2)+L('M23 53Q32 57 41 53',mint,1.2)+L('M25 19Q32 21 39 19',rim,.85)
 )
}
function battery(starter){
 return starter?three(
  P('M7 23L13 16H55L58 21V50L53 55H7Z',dark,ink,2.4)+R(11,10,9,10,1,rim)+R(44,10,9,10,1,rim),
  F('M9 29H52V52H9Z',steel)+F('M8 21L15 17H54L51 21Z',rim)+R(7,22,47,6,1,dark)+R(12,32,28,16,1,white,dark,1)+bands(41,32,7,17,red),
  L('M16 40H26M21 35V45M30 40H36',ink,2.4)+bands(11,11,8,4,red)+L('M10 24H46M44 34V46',rim,.9)
 ):three(
  R(11,14,42,42,4,green,ink,2.4)+P('M20 14V8L23 5H42L45 8V14H39V10H26V14Z',steel),
  R(14,18,35,13,1,dark)+bands(15,35,33,16,sage)+L('M15 54H48M50 20V51',dark,2)+R(17,21,17,6,1,ink),
  repeat(3,i=>bands(19+4*i,22,3,4,mint))+C(42,24,3,amber)+P('M33 33L24 44H30L28 50L39 39H33Z',sun,green,.8)+L('M15 16H47',white,1)
 )
}
function bottle(color=blue,large=false){
 const scale=large?.94:.87
 return three(
  P('M25 14V8H38V14C38 18 46 20 46 25V53Q46 58 41 58H22Q17 58 17 53V25C17 20 25 18 25 14Z',mint,ink,2)+R(24,5,15,7,1,color),
  F('M20 24H43V53Q43 56 40 56H23Q20 56 20 53Z',color)+F('M39 21Q44 23 44 26V54L40 56Z','#253b3555')+bands(18,30,27,17,white),
  L('M21 27Q21 23 27 19M21 49V53M27 8H35',white,1.8)+P('M31 31C29 35 25 38 26 41C27 46 36 46 37 41C38 38 34 35 31 31Z',color,'none')+L('M19 48H44M20 53H43',dark,1)
 ).map(layer=>large?layer:G('translate(4 4) scale('+scale+')',layer))
}
function backpack(color,style){
 const side=style===3
 return side?three(
  R(5,20,54,18,6,dark)+R(13,16,38,33,9,color),
  R(16,25,32,20,6,green)+bands(17,26,30,3,rim),
  L('M37 29V36',white,2)+R(22,35,13,5,1,wood,dark,1)
 ):three(
  P('M23 15V11Q23 4 32 4Q41 4 41 11V16L36 14V10H28V15Z',dark)+R(9,24,46,29,6,dark)+R(14,11,36,47,8,color,ink,2),
  P('M19 15H45L49 23V31Q32 37 15 31V23Z',sage,dark,1.2)+R(18,37,28,17,4,green)+L('M22 17V34M42 17V34',dark,4),
  R(19,24,6,5,1,amber)+R(39,24,6,5,1,amber)+L('M19 42H44M23 44V48',rim,1.6)+R(27,18,10,5,1,wood,dark,1)+
  (style===5?medic(32,45,.8):style===2?R(10,9,44,12,5,wood)+L('M18 10V20M46 10V20',dark,3):'')
 )
}
function caseBox(color,medical){
 return three(
  P('M21 20V12L24 9H40L43 12V20H38V15H26V20Z',steel)+R(6,17,52,36,5,color,ink,2.3),
  F('M8 34H56V46L52 51H12L8 47Z',dark)+L('M9 31H55M14 20V49M50 20V49',ink,2.5)+L('M9 25V22L12 20H44',white,1.4),
  R(11,26,7,9,1,amber)+R(46,26,7,9,1,amber)+(medical?medic(32,35,.95):C(32,36,6,color))+L('M21 48H43',rim)
 )
}
function pistol(){
 return three(
  P('M8 14H55V17H59V30H35L32 36H28L23 53H9L7 49L14 32L9 29Z',steel,ink,2.4)+R(25,26,17,13,4,'none',ink,2.7),
  P('M16 31H28L21 50H10Z',dark)+bands(9,15,46,6,rim)+bands(9,24,48,4,dark)+R(7,49,17,5,1,green)+R(50,11,5,4,.5,dark),
  L('M32 29Q30 34 36 35M17 13V11H12V13',ink,2.2)+L('M57 19V26',ink,3.8)+
  L('M11 18L13 23M15 18L17 23M19 18L21 23M22 17H45',steel,1.5)+L('M16 36H23M15 40H22M14 44H20',rim,1)+C(28,27,1.7,amber)
 )
}
function paper(color,mode,n){
 const width=mode==='map'?48:36
 const shape=mode==='map'?P('M7 15L23 10L40 16L56 10V49L41 55L23 49L7 55Z',white,ink,2):
  R(14,8,width,48,2,mode==='book'?color:white,ink,2)
 const mat=mode==='map'?F('M23 12L40 17V53L23 48Z','#bcc4a8')+L('M9 34L22 24L41 30L53 24M34 14L34 36L24 42L24 48',blue,3):
  bands(16,10,5,44,mode==='book'?dark:'#b6b798')+L('M24 50H46M24 53H46',mode==='book'?white:steel)
 const functional=mode==='map'?L('M13 44L25 32L39 41L48 19',rust,2.1)+C(48,19,3.8,red)+C(13,44,2.5,sage):
  mode==='book'?R(25,15,20,15,1,white,dark)+L('M28 20H41M28 25H38',dark,2)+bands(37,44,6,13,amber):
  L('M25 16H43M25 22H37M25 29H44M25 35H44M25 41H31',steel,1.8)+R(34,39,11,7,0,'none',color,2)
 return three(shape,mat,functional)
}
function packet(color,type,n=1){
 const icon=type==='food'?R(21,24,17,17,3,wood)+R(26,27,17,17,3,sun)+repeat(4,i=>C(31+i%2*6,32+Math.floor(i/2)*6,1,wood,wood,.4)):
  type==='seed'?P('M32 40Q17 33 25 25Q35 28 32 40Q32 24 42 23Q44 35 32 40',green)+L('M32 40V45',green,2):
  type==='aid'?medic(32,33,1.2):
  type==='nuts'?C(27,30,6,wood)+C(36,37,8,rust)+C(26,40,5,sun)+L('M33 35L39 38',wood,2):
  type==='ice'?L('M32 22V42M23 27L41 37M23 37L41 27M28 23L32 27L36 23M28 41L32 37L36 41',white,2):
  L('M23 27H41M23 33H41M23 39H35',white,3)
 return three(
  P('M12 9H52L49 16L52 48L54 56H10L14 47L16 16Z',color,ink,2.3),
  F('M18 18H47V46H17Z',type==='nuts'?green:dark)+L('M15 13H49M14 51H50',white,1.8),
  icon+L('M19 11V15M23 11V15M27 11V15M31 11V15M35 11V15M39 11V15M43 11V15',ink,.8)
 )
}
function pill(n,color){
 if(n===1)return three(
  P('M9 20L40 10C55 8 61 33 48 41L21 54C10 58 1 32 9 20Z',white,ink,2.2),
  P('M9 20Q23 19 26 37Q29 54 19 54Q7 53 6 36Q5 24 9 20Z','#c7c7ac',steel)+
  P('M22 17Q35 18 37 32Q39 42 33 48L43 44Q51 38 44 24Q40 15 32 14Z',mint,green,1),
  C(16,36,6,dark,steel,3)+L('M12 24Q21 27 22 36M39 17Q48 18 51 27',white,2)
 )
 if(n===3)return three(G('rotate(-38 32 32)',R(5,22,54,20,8,'#d7ad81')),
  G('rotate(-38 32 32)',R(22,24,20,16,2,white,wood,1)),
  G('rotate(-38 32 32)',repeat(4,i=>C(i<2?14:50,29+6*(i%2),1.6,rust,'none'))))
 if(n===4)return three(P('M13 10L28 6L53 54L39 59Z',wood)+P('M8 16L15 12L38 57L30 59Z',rust),
  L('M23 11L43 50',sun,2.5),L('M13 24L30 16M24 47L42 39',steel,7)+L('M13 23L30 15M24 46L42 38',white,2))
 if(n===5)return three(R(20,15,25,42,6,rust)+R(24,7,17,10,1,white),bands(20,28,25,22,mint)+L('M25 21H40',white,2),medic(32,39,.8))
 return packet(color,'aid')
}
function radio(portable){
 return portable?three(
  R(16,19,33,39,4,dark)+R(21,5,5,17,2,steel)+R(36,13,8,7,1,steel)+R(12,28,5,14,1,rust),
  R(19,22,27,15,2,steel)+R(21,24,23,9,1,mint)+R(20,39,24,13,1,ink),
  repeat(3,i=>L('M23 '+(42+i*3.5)+'H41',rim,1.4))+L('M24 27H36',dark,2)+C(41,28,2,amber)+L('M23 7V14',rim,1)
 ):three(
  L('M12 26L45 6',dark,4)+L('M13 25L45 6',rim,1.2)+R(6,20,52,34,4,'#586b68',ink,2.2),
  R(9,24,44,9,1,dark)+C(22,43,9,dark)+C(44,43,6,steel),
  repeat(4,i=>L('M16 '+(39+i*2.7)+'H28',rim,.9))+L('M12 28H50M42 43L46 39',sun,1.5)+L('M35 25V32',red,2)
 )
}
function bigTool(mode,color){
 const handle=mode==='bar'?P('M10 58L6 55L26 19Q35 2 45 7L55 13L50 20L40 15L36 16L14 53Z',rust,ink,2):
  G('rotate(36 32 32)',R(28,16,8,43,2,color))
 if(mode==='bar')return three(handle,L('M12 49L31 17Q36 9 42 11',red,2.5)+L('M45 11L53 16M10 51L14 53',rim,3),L('M54 15L48 13',ink,2))
 if(mode==='wrench')return three(
  P('M30 23Q28 8 45 6L39 16L45 23L57 17Q56 34 39 33L22 51L18 57H10L6 52L10 43Z',rim,ink,2.2),
  L('M17 44L35 26M38 31Q50 32 54 23',steel,3.6),C(14,49,3,ink)+L('M19 37L28 29',white,1.2)
 )
 if(mode==='baton')return three(G('rotate(33 32 32)',R(27,5,10,54,4,dark)),
  G('rotate(33 32 32)',R(26,36,12,16,2,steel)+L('M29 9V31',rim,1.5)),
  G('rotate(33 32 32)',L('M24 34H40M26 54H38',ink,3.8)+L('M27 41H37M27 46H37',dark,2)))
 return three(handle,P('M34 9L46 9L58 17L52 26L43 21L34 14Z',rim),L('M42 12L54 20',white,1.7)+L('M18 46L25 36',dark,2))
}
function multimeter(){
 return three(R(15,6,32,49,5,amber,ink,2.5)+L('M24 51V56Q23 61 9 56V31M41 49V57Q56 61 55 42V31',steel,2.4),
  R(18,9,26,43,2,dark)+R(20,12,22,13,1,mint)+C(31,37,9,steel),
  L('M25 19H37M31 32V42',ink,2)+C(25,48,2,red)+C(38,48,2,amber)+L('M55 41V24',red,3)+L('M9 38V25',rim,3))
}
function cartridge(mag){
 return mag?three(
  P('M23 8H42L44 53H17Z',steel,ink,2.5)+R(15,50,32,7,2,dark),
  P('M26 13H37V46H22Z',dark,ink,1.2)+bands(22,9,19,6,amber),
  repeat(4,i=>C(31,20+i*7,1.6,i===0?amber:rim))+L('M19 49L24 17',rim,1.6)
 ):three(
  R(23,21,18,33,2,amber)+P('M24 23Q24 10 32 6Q40 10 40 23Z',rust)+R(21,52,22,5,1,wood),
  bands(35,24,5,26,wood)+L('M27 25V48',sun,2.3),
  L('M24 43H40M24 47H40',dark,1.2)+L('M27 19Q27 14 31 12',wood,2)
 )
}
function key(style){
 if(style===4)return three(R(9,16,46,34,4,white)+R(27,9,10,12,3,steel),bands(11,39,42,7,blue)+R(13,22,14,14,1,dark,'none'),C(20,27,3,white)+L('M16 33H24',white,3)+L('M32 25H48M32 30H44M32 35H40',dark,1.5))
 const van=style===2
 return three(
  P('M35 22L42 29L28 44L23 42L23 50L17 50L16 55H8V48Z',rim,ink,2)+C(43,19,14,van?dark:amber),
  C(44,18,8,van?steel:dark)+L('M11 49L31 29',steel,1.2),
  van?R(38,15,12,8,2,amber)+bands(41,16,6,2,sun):C(44,18,4,white)
 )
}
function canister(){
 return three(
  P('M11 21L22 14V8H30V14H49L55 20V54L50 57H14L9 52Z',rust,ink,2.3)+P('M32 14V7H51V14H47V11H36V14Z',green),
  R(13,22,37,30,4,red,dark,1.5)+L('M17 26L46 48M17 48L46 26',rust,4),
  R(11,10,13,8,2,dark)+P('M32 27Q20 41 32 44Q43 41 32 27Z',sun)
 )
}
function light(mode){
 if(mode==='battery')return three(R(23,10,18,47,3,amber)+R(28,5,8,6,1,rim),bands(24,20,16,32,dark),L('M28 25H36M32 22V29M28 47H36',white,2.1)+L('M27 13V18',sun,2.5))
 return three(
  P('M7 48L31 22L32 13L41 6L58 24L50 33L41 33L17 58Z',dark,ink,2),
  L('M14 47L35 25',steel,6)+P('M40 8L56 24L52 28L36 13Z',amber),
  L('M20 38L26 44M16 42L22 48M12 46L18 52',ink,1.4)+L('M43 11L53 22',sun,2)+C(34,31,3,red)
 )
}
function jacket(color,pants=false){
 if(pants)return three(P('M16 9H47L53 55L36 58L32 29L27 57L11 55Z',color),L('M17 16H47M33 18V29',dark,2),R(29,12,6,6,1,rim)+L('M19 48H26M38 48H47',white,1))
 return three(
  P('M23 7L13 12L5 39L14 44L19 29L16 54H48L45 28L50 44L59 39L52 13L40 7L32 14Z',color,ink,2.1),
  F('M18 18L25 20L24 48H32L48 52H16Z','#26393477')+P('M22 8L32 14L41 8L45 16L37 22L32 17L26 22L18 16Z',steel)+bands(18,46,28,6,dark),
  L('M32 17V52M11 33L17 35M48 34L56 32',white,1.3)+R(21,27,8,7,1,mint,dark,1)+R(35,27,8,7,1,mint,dark,1)
 )
}
function boots(color){
 const boot=P('M10 15H31V35L46 42V51L42 55H9Z',color)+P('M8 49H47V55L40 58H22V56H17V58H8Z',dark)
 return three(G('translate(8 -8)',boot)+boot,F('M11 19H17V47H11Z',rust)+bands(10,16,20,5,steel),
  L('M22 25H31M22 30H31M22 35H31M23 40H34M33 45H43',white,1.7)+L('M16 51V55M36 51V55M40 51V55',ink,2))
}
function cart(){
 return three(L('M9 10H17L25 49H55',dark,6)+C(26,51,7,steel)+C(47,51,7,steel),
  P('M20 17H56L50 41H25Z',green)+L('M21 21H55M26 40H49',rim,2),
  C(26,51,3,rim)+C(47,51,3,rim)+L('M28 25L30 35M35 25V35M42 25V35M49 25L47 35',amber,2.6)+R(5,6,14,7,2,rust))
}
function crate(color,n){
 return three(P('M6 17L16 12H56V45L48 53H6Z',color),F('M47 19L55 13V44L47 51Z',dark)+L('M8 19H47V51',wood,3),L('M11 23L42 48M11 48L42 23',dark,3)+R(19,24,16,7,1,white))
}
function can(color,n){
 return three(R(13,11,38,43,6,steel),bands(14,18,36,29,color)+L('M17 14H47M16 50H48',white,2),C(32,32,11,white)+L('M25 35L32 28L40 35',green,3))
}
function fresh(n,color){
 if(n===13)return three(P('M6 33Q26 10 43 29L57 20L54 33L57 45L43 37Q24 51 6 33',blue),L('M10 34Q30 42 40 34',mint,4),C(16,30,2,white)+L('M25 27L29 37M30 27L34 36',dark,1.5))
 if(n===2||n===5)return three(P('M9 55Q13 39 29 16Q38 11 46 25Q26 51 9 55',n===2?amber:green),L('M36 15L37 6M43 20L56 16M41 14L49 7',sage,6),L('M24 28L31 33M30 21L37 25M15 43L20 46',wood,2))
 if(n===9)return three(P('M14 37Q15 16 32 7Q48 14 49 37C53 64 10 64 14 37',white),F('M44 21Q54 51 29 52Q48 38 44 21',wood),L('M21 31Q22 21 29 18',sun,3))
 return three(P('M30 18Q44 10 52 24Q59 39 42 54L31 52L22 54Q7 46 10 29Q15 14 30 18',color),
  F('M49 24Q58 39 42 52L31 50L23 52Q42 45 49 24','#38292777'),L('M32 20L29 7',rust,3)+P('M32 15Q37 4 50 9Q41 20 32 15',green)+L('M17 31Q17 25 25 23',sun,2))
}
function sporting(n,color){
 if(n===9)return three(L('M17 6Q53 32 17 58',wood,4),L('M17 6V58',rim,1),P('M42 28L54 32L42 36Z',steel)+L('M9 32H48',white,2))
 return three(P('M6 44L19 35L29 24L44 14L51 20L41 33L30 35L22 43L12 54Z',color,ink,2)+L('M41 22L58 7',dark,4),L('M23 36L40 20',steel,8)+R(29,31,9,13,1,dark),L('M28 25L44 13M51 12L56 7',rim,1.8)+bands(32,34,4,5,amber))
}
function wheel(color){
 return three(C(32,32,26,dark,ink,2.7),C(32,32,18,steel)+C(32,32,13,rim),
  repeat(6,i=>G('rotate('+i*60+' 32 32)',C(32,23,2.5,dark)+L('M29 9H36',steel,2)))+C(32,32,5,color))
}
function cable(color,n){
 return three(C(31,35,20,'none',ink,10),C(31,35,20,'none',color,6),L('M13 29L27 14L37 8',dark,4)+R(35,5,13,9,2,steel)+L('M49 7H56M49 12H56',rim,2))
}
function metal(color,n){
 return three(P('M9 38L17 18L34 11L52 20L54 42L39 53L20 51Z',steel,ink,2.5),
  P('M12 37L24 25L47 24V43L23 47Z',dark)+C(32,35,10,color),C(32,35,4,ink)+L('M19 19L36 14L47 21',rim,2.6)+R(13,37,8,5,1,white))
}
function dish(color,n){
 return three(P('M11 25H53V39L45 48H18L11 40Z',color,ink,2)+L('M12 27H6V35H12M52 27H58V35H52',dark,4),
  F('M13 28H20V42H45L42 46H19L13 39Z',steel)+P('M10 24L19 18H45L54 24Z',rim),
  R(27,13,10,5,2,dark)+L('M23 29H48M24 43H39',white,1.2))
}
function bird(color,n){
 return three(P('M7 36Q10 10 32 10Q54 10 56 36L59 43H49L42 53H34V42L11 45Z',color,ink,2),
  P('M13 30H51L45 42H14Z',steel)+L('M23 15Q30 11 43 17',rim,2),
  C(43,34,4,dark)+L('M17 34H33',white,2))
}
function shaft(color,tool){
 const rod=tool==='arrow'||tool==='bolt'
 const head=rod?P('M27 15L32 4L37 15Z',rim):
 tool==='blade'?P('M29 32L29 7L35 11L40 21L36 33Z',rim):
 tool==='shovel'?P('M22 11Q28 4 42 13V25H22Z',steel):
 tool==='pick'?P('M16 9H47L34 16H26Z',steel):
 tool==='axe'?P('M23 10L47 4L45 22L24 15Z',steel):
 tool==='pry'?P('M28 31L29 14L33 6L34 18L35 31Z',rim):
 tool==='rake'?L('M18 11H47M18 11V17M25 11V17M40 11V17M47 11V17',steel,3):
 tool==='saw'?P('M26 41L27 8L36 6L34 14L37 15L34 18L37 21L34 24L37 28L34 32L37 36L34 39Z',rim):
 tool==='pen'?P('M28 19L32 5L36 19Z',wood):R(26,7,12,34,4,color)
 const shape=rod?L('M32 12V59',wood,3):R(28,11,8,47,2,wood)
 const mat=rod?P('M32 42L24 49V58L32 54L41 58V49Z',color):R(27,40,10,18,2,color)
 return three(shape,head,mat+L(rod?'M32 41V56':'M29 46H34M29 52H34',dark,1)).map(x=>G('rotate(38 32 32)',x))
}
function frame(color,n,face=false){
 const wide=n%2===1,x=wide?7:16,w=wide?50:32
 return three(R(x,13,w,38,1,color),R(x+4,17,w-8,30,1,face?blue:wood),
  face?L('M19 36L31 23M26 39L39 26',white,2):
  L('M'+(x+6)+' 23H'+(x+w-6)+'M'+(x+6)+' 31H'+(x+w-6)+'M'+(x+6)+' 39H'+(x+w-6),rust,1.8))
}
function timer(color,n){
 return three(R(24,5,16,54,4,steel)+C(32,32,20,dark),C(32,32,15,color),
  L('M32 21V32L'+(n%2?40:25)+' 35',white,2.4)+C(32,32,2,dark))
}
function tent(color){
 return three(P('M4 50L24 12L42 15L60 48L42 52Z',color),P('M6 48L24 12L42 50Z',sage),P('M13 48L24 22L33 48Z',dark)+L('M9 49H55',sun,2))
}
function firstAid(n,color){
 if(n===1)return shaft(white,'pry')
 if(n===2)return three(L('M16 8V24Q16 41 31 40T45 25V8',steel,5),L('M31 40Q29 58 51 49L51 37',mint,3),C(51,36,6,rim)+C(51,36,2,steel))
 if(n===3)return three(L('M34 10L17 53M34 10L47 54',dark,5),L('M34 10L17 53M34 10L47 54',rim,3),C(34,11,4,steel))
 if(n===4)return scissors(color)
 if(n===8)return three(R(5,20,54,24,9,'none',white),R(13,15,38,34,4,mint),L('M18 22H46M18 30H46M18 38H46',blue,2))
 if(n===10)return jacket(white)
 return caseBox(color,true)
}
function scissors(color){
 return three(L('M19 45L47 8M45 45L18 8',dark,6),L('M19 45L47 8M45 45L18 8',rim,3),
  C(17,48,8,'none',color,4)+C(47,48,8,'none',color,4)+C(32,27,3,steel))
}
function snack(color){
 return three(P('M7 16L55 13L58 43L9 50Z',color),F('M19 17L45 15L47 44L21 48Z',sun),
  C(34,31,9,rust)+L('M14 24L15 41M50 20L52 39',white,1.5))
}
function hygiene(color,n){
 if(n===1)return three(R(9,16,46,32,9,white),R(13,19,38,21,6,mint,'none'),C(42,12,6,blue)+C(52,23,4,blue))
 if([6,10].includes(n))return bottle(mint,n===10)
 if(n===4)return three(R(9,16,46,32,3,sun),bands(10,38,44,8,green),repeat(5,i=>C(15+i*8,i%2?25:32,2,amber,'none')))
 return frame(color,n)
}
function travel(n,color){
 if(n===1)return tent(color)
 if(n===4)return timer(mint,n)
 if(n===5)return three(R(9,12,19,39,4,green)+R(36,12,19,39,4,green),R(22,18,20,14,2,dark),C(18,44,8,blue)+C(45,44,8,blue))
 if(n===6)return bottle(green,true)
 if(n===8)return three(R(21,8,22,47,5,blue),R(24,18,16,24,1,mint),L('M28 20V40M33 20V40M38 20V40',dark,2))
 if(n===9)return light('battery')
 if(n===7)return dish(steel,n)
 if(n===11||n===12)return caseBox(color,false)
 if(n===13)return three(R(22,22,20,36,4,white),L('M32 13V25',dark,2),P('M32 5Q17 22 32 21Q43 21 32 5Z',amber))
 if(n===10)return cart()
 return backpack(color,n)
}
function pin(color,n){
 const points=n%2?['M20 6L44 25','M8 32L31 55']:['M23 8L42 24','M20 15L35 33']
 return three(L('M13 53L46 14',dark,7),L('M13 53L46 14',rim,3)+L(points[0],color,5),
  L(points[1],steel,3)+C(23,40,4,color))
}
function kit(tag,n,color){
 switch(tag){
  case 'snack':return snack(color)
  case 'camp':return travel(n,color)
  case 'clinic':return firstAid(n,color)
  case 'wash':return hygiene(color,n)
  case 'melee':return shaft(color,['','pole','','axe','axe','blade','blade','blade','pole','pick','pole','shovel'][n-1])
  case 'farm':return n===4?dish(green,n):n===5?scissors(green):n>12?cable(sage,n):shaft(green,n===1?'shovel':n===2?'rake':'pick')
  case 'tools':return [2,8,10,11,14,15].includes(n)?shaft(color,n===8?'saw':'pry'):n===13||n===3?scissors(color):bigTool('tool',color)
  case 'build':return n<6||n===10?frame(color,n,n===10):n<=9?pin(steel,n):n===14?cable(rust,n):crate(color,n)
  case 'salvage':return n===1||n===4?frame(color,n):n===11?metal(rim,n):n<5||n===12?pin(color,n):cable(color,n)
  case 'garage':return n===1?cart():n===3?shaft(blue,'pry'):n===4?cable(amber,n):n===5?timer(white,n):caseBox(red,false)
  case 'ammo':return caseBox(green,false)
  default:return
 }
}
function resize(shape,k,x=0){
 return shape.map(s=>G('translate(32 32) rotate('+x+') scale('+k+') translate(-32 -32)',s))
}
export function layers(d){
 const n=d.number,id=d.id,tag=d.tag,color=colors[(n-1)%colors.length]
 if(id==='power_16')return solarModule()
 if(id==='camp_08')return waterFilter()
 if(id==='camp_09')return waterCartridge()
 if(id==='camp_15')return three(P('M13 16Q32 6 51 16V52Q32 62 13 52Z','#5d7777',ink,2.4),P('M13 16Q32 7 51 16Q32 27 13 16Z','#a7b3a5',ink,1.3)+L('M14 30Q32 39 50 30M14 45Q32 54 50 45','#354b4c',3)+L('M19 24V44','#8ba499',2.2),R(27,10,10,6,2,steel)+L('M46 47V52H56V56',steel,4)+R(49,46,8,4,1,amber))
 if(id==='camp_16')return three(repeat(4,i=>G('translate('+(-10+i*8)+' '+(i%2*3)+')',P('M19 11L24 9L46 49L45 56L39 52Z','#ac8965',ink,2))),repeat(4,i=>G('translate('+(-10+i*8)+' '+(i%2*3)+')',L('M23 13L43 50','#d6b287',1.8))),P('M13 25L39 17L45 24L19 32Z','#6e6f4f',ink,1.3)+L('M17 27L40 20','#b6ab79',1.4)+P('M22 35L46 28L50 34L27 42Z','#6e6f4f',ink,1.3)+L('M26 37L47 31','#b6ab79',1.4))
 if(tag==='auto'&&n>=21&&n<=23){
  // Native laminated windshields in three real compatibility sizes: a wide
  // tapered pane and black bonding rim, cold glass reflections and curvature.
  const k=n-21,x=8-k*2,r=64-x,t=16-k*2,b=48+k*2,a=13-k
  const contour='M'+(x+a)+' '+t+'L'+(r-a)+' '+t+'Q'+(r-a+3)+' '+(t+1)+' '+(r-a+4)+' '+(t+5)+'L'+r+' '+(b-4)+'Q'+r+' '+b+' '+(r-5)+' '+b+'H'+(x+5)+'Q'+x+' '+b+' '+x+' '+(b-4)+'L'+(x+a-4)+' '+(t+5)+'Q'+(x+a-2)+' '+(t+1)+' '+(x+a)+' '+t+'Z'
  return three(P(contour,dark,ink,2.4),P('M'+(x+a+2)+' '+(t+4)+'H'+(r-a-2)+'L'+(r-5)+' '+(b-5)+'H'+(x+5)+'Z','#5d929b',rim,1.3)+F('M'+(x+a+3)+' '+(t+5)+'H'+(r-a-4)+'L'+(r-7)+' '+(b-7)+'L'+(x+8)+' '+(b-7)+'Z','#699ba2'),L('M'+(x+a+5)+' '+(t+7)+'L'+(r-a-8)+' '+(t+7)+'M'+(x+10)+' '+(b-10)+'L'+(x+17)+' '+(t+9),white,1.6)+L('M'+(x+9)+' '+(b-4)+'H'+(r-9),steel,1.3)+repeat(k+1,i=>R(24+i*6,b-4,4,2,0,mint,'none',0)))
 }
 if(tag==='auto'&&n>=24&&n<=27){
  // Heated rear safety glass: native flatter silhouette and fine defroster
  // traces. Ambulance has a narrow actual mirrored cargo-door pane instead.
  const k=n-24,x=k===3?17:8-k*2,r=64-x,t=k===3?9:17-k*3,b=k===3?55:48+k*2,a=k===3?2:6-k
  const contour='M'+(x+a)+' '+t+'H'+(r-a)+'Q'+r+' '+t+' '+r+' '+(t+6)+'V'+(b-6)+'Q'+r+' '+b+' '+(r-5)+' '+b+'H'+(x+5)+'Q'+x+' '+b+' '+x+' '+(b-6)+'V'+(t+6)+'Q'+x+' '+t+' '+(x+a)+' '+t+'Z'
  return three(P(contour,dark,ink,2.4),P('M'+(x+a+2)+' '+(t+4)+'H'+(r-a-2)+'L'+(r-5)+' '+(b-5)+'H'+(x+5)+'Z','#668582',rim,1.3)+L('M'+(x+7)+' '+(t+7)+'H'+(r-7),white,1.6)+L('M'+(x+8)+' '+(b-9)+'L'+(x+13)+' '+(t+9),white,1.1),k===3?L('M'+(x+7)+' '+(b-8)+'H'+(r-7),steel,1.5):repeat(4+k,i=>L('M'+(x+7)+' '+(t+11+i*3)+'H'+(r-7),'#bd9b73',.7))+L('M'+(x+6)+' '+(b-5)+'H'+(r-6),steel,1.3))
 }
 if(tag==='auto'&&[10,28,29].includes(n)){
  // Original muffler family: compact cylindrical resonator, broad oval
  // pressed-steel M silencer, and a long twin-chamber heavy body.
  if(n===28)return three(P('M8 37L15 34L19 28L42 18Q47 16 50 22L54 30Q54 35 49 37L26 47L20 46L10 50L7 46L17 41L18 37L11 41Z',steel,ink,2.1),
   P('M20 30L42 20Q46 18 49 24L51 30L27 43Q24 45 21 41Z',rim,ink,1.3)+L('M24 33L44 24M27 39L47 30',white,1.4),
   L('M18 29L25 44M40 20L47 37',dark,2)+P('M7 46L10 45L12 49L9 51Z',dark,ink,1.2))
  if(n===29)return three(P('M4 38L13 34L17 25L50 12L57 16L60 37L54 44L21 56L13 49L9 50L5 46L14 42V38L7 42Z',steel,ink,2.3),
   P('M20 26L49 15L54 20L56 35L51 41L23 52L19 47Z',rim,ink,1.4)+P('M20 39L53 27L55 34L22 47Z',steel,ink,1.1),
   L('M22 30L50 19M23 35L51 23',white,1.5)+L('M31 22L37 47M45 17L51 41',dark,1.8)+R(55,20,5,4,1,dark)+R(55,30,5,4,1,dark))
  return three(P('M6 38L15 34L21 23Q24 18 30 18L47 15L54 22L57 35Q57 40 51 43L28 50Q22 52 18 47L9 51L6 47L16 43L17 37L9 42Z',steel,ink,2.2),
   P('M22 25Q25 21 31 21L46 18L51 24L53 34Q54 38 49 40L28 47Q24 49 21 43Z',rim,ink,1.3)+P('M21 36L51 28L53 34L26 44Z','#76868a',ink,1.1),
   L('M27 26L46 21M29 30L49 25',white,1.5)+L('M24 22L28 47M45 18L50 41',dark,1.6)+R(51,21,6,5,1,dark))
 }
 if(tag==='auto'&&(n===30||n===31)){
  // Smaller pressed steel compact rim and a deeper heavy wheel. Native
  // game ink, cool steel and centre plate; different real bolt silhouettes.
  const small=n===30,r=small?22:27,inner=small?17:21,bolts=small?4:8,hub=small?5:7
  return three(C(32,32,r,dark,ink,2.4),C(32,32,r-3,steel,ink,1.4)+C(32,32,inner,small?'#a1aca4':'#798a8b',ink,1.2)+C(32,32,hub+3,dark,ink,1.4),
   repeat(bolts,i=>G('rotate('+(i*360/bolts)+' 32 32)',small?P('M29 12L35 12L36 19L32 22L28 19Z',dark,ink,1)+C(32,24,1.6,rim,ink,1):R(29,8,6,9,1,dark,ink,1.1)+C(32,21,2.1,rim,ink,1)))+C(32,32,hub,steel,ink,1.1)+L('M28 30L36 30',white,1.2))
 }
 if(id==='auto_01'||id==='power_05')return battery(id==='auto_01')
 if(tag==='drink')return bottle(n<=2?blue:n===6?white:color,n===2||n===6)
 if(id==='clinic_05')return caseBox('#73958b',true)
 if(id==='clinic_07')return caseBox(rust,true)
 if(id==='carry_01'||id==='carry_02'||id==='carry_03')return backpack(n===1?rust:green,n)
 if(id==='ranged_01')return pistol()
 if(id==='carry_12')return cart()
 if(id==='cartpart_01')return three(
  C(32,33,23,dark,ink,2.5)+C(32,33,20,'#3d4b4b',ink,1.2),
  C(32,33,13,steel,ink,2)+C(32,33,9,rim,ink,1.2)+repeat(5,i=>G('rotate('+i*72+' 32 33)',R(29,18,6,7,1,ink,dark,.8))),
  C(32,33,4,wood,ink,1.4)+repeat(12,i=>G('rotate('+i*30+' 32 33)',L('M29 11L35 14',steel,1.2)))+L('M15 26Q17 20 23 17',rim,1.4)
 )
 if(id==='clinic_06')return packet(blue,'ice')
 if(id==='clinic_12')return three(R(7,16,50,37,2,white),bands(8,19,48,8,mint)+bands(8,38,48,12,green),medic(32,43,.65)+L('M14 31H39M14 34H31',steel))
 if(id==='snack_01')return packet(wood,'nuts')
 if(id==='pantry_07')return packet(amber,'food')
 if(tag==='med'&&n<=5)return pill(n,n===2?mint:color)
 if(id==='melee_01')return bigTool('bar',red)
 if(id==='melee_03')return bigTool('baton',dark)
 if(id==='tools_04')return bigTool('wrench',rim)
 if(id==='garage_02')return resize(bigTool('wrench',rim),.9,70)
 if(id==='tools_16')return multimeter()
 if(tag==='signal'&&n<=2)return radio(n===2)
 if(id==='power_01')return light('battery')
 if(id==='power_13')return light('flashlight')
 if(tag==='pocket'&&n<=4)return n===1?resize(key(3),.82,-60):key(n)
 if(tag==='paper'){
  if(n===3||n===4)return resize(shaft(n===3?wood:blue,'pen'),n===3?1:.87)
  return paper(n===5?green:color,n===1?'map':n===5||n>=8&&n<14?'book':'sheet',n)
 }
 if(tag==='ammo'&&n<=11){
  if(n===6||n===7)return resize(shaft(n===6?amber:red,n===6?'arrow':'bolt'),n===6?1:.83)
  return resize(cartridge(n>=8),n===1||n===8?1:.9+n*.005,n===1||n===8?0:n*2)
 }
 if(id==='garage_07')return canister()
 if(id==='garage_08')return three(P('M32 6Q54 30 51 41C47 60 17 61 13 41Q10 30 32 6',amber),L('M31 13L19 32',sun,2.4),P('M33 21L23 38H31L29 48L42 31H34Z',dark))
 if(id==='garage_12')return three(R(10,14,42,38,4,rust),R(15,18,32,28,2,dark)+L('M24 13Q13 4 8 11V23M43 13Q54 5 56 13V24',rim,3),bands(18,21,26,6,mint)+L('M20 33V43M15 38H25M35 38H44',amber,2.3))
 if(id==='guard_10')return boots(rust)
 if(id==='wear_09')return jacket(wood)
 if(id==='utility_07')return three(R(16,12,26,43,5,green)+C(37,13,7,'none',amber,3),R(19,22,20,23,2,dark)+L('M24 29H35M24 34H35M24 39H35',steel,2),C(24,18,2,red)+L('M47 24Q55 31 47 39M52 20Q64 31 52 43',amber,2))
 const custom=kit(tag,n,color)
 const art=custom??(tag==='carry'?backpack(color,n):tag==='fresh'?fresh(n,[wood,rust,white,red,sage,green,red,sage,white,amber,sun,rust,steel,wood,white,rust][n-1]):
 tag==='ranged'?sporting(n,n<6?steel:wood):tag==='auto'&&n>=14&&n<=18?wheel(color):
 tag==='guard'?n<=8?bird(color,n):n>=10&&n<=12?boots(color):jacket(color):
 tag==='wear'?jacket(color,n>=11&&n<=14):tag==='kitchen'?dish(color,n):tag==='camp'&&n===6?bottle(green,true):
 tag==='cans'?can(color,n):tag==='home'?crate(color,n):tag==='farm'&&n>=6&&n<=12?packet(color,'seed'):
 tag==='tools'||tag==='melee'||tag==='farm'?bigTool('tool',color):
 tag==='signal'?radio(n%2===0):tag==='power'?n<5?light('battery'):cable(color,n):
 tag==='garage'&&n>=9?canister():['salvage','auto','build','garage'].includes(tag)?metal(color,n):
 tag==='pocket'?paper(color,'sheet',n):tag==='utility'?light('flashlight'):
 ['med','clinic','wash'].includes(tag)?packet(color,'aid'):packet(color,n%2?'food':''))
 const k=(n%5)*.02+.84
 return art.map(body=>G('translate(32 32) rotate('+((n*7+tag.charCodeAt(0))%23-11)+') scale('+k+' .9) translate(-32 -32)',body))
}

export function vector(d,pose){
 const [shape,mat,detail]=layers(d)
 const icon=pose==='icon',key=d.id+'_'+pose
 const side=icon?'':G('translate(0 5)',shape)
 const transform=icon?'scale(2)':'matrix(1.68 .26 -.32 1.22 21 15)'
 return '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" stroke-linejoin="round" stroke-linecap="round">\n'+
  '<g transform="'+transform+'"><g id="'+key+'_shape">'+side+shape+'</g>\n'+
  '<g id="'+key+'_material">'+mat+'</g>\n<g id="'+key+'_function">'+detail+'</g>\n'+
  '<circle id="'+key+'_grip" cx="32" cy="33" r=".2" fill="'+dark+'"/></g>\n</svg>'
}
async function proofs(items,output){
 const {createCanvas,loadImage}=await import('@napi-rs/canvas')
 const tile=90,width=Math.min(10,items.length),h=Math.ceil(items.length/width)
 const sheet=createCanvas(width*tile,2*h*tile),c=sheet.getContext('2d')
 for(const [j,d] of items.entries())for(const [i,name] of ['icon','floor'].entries()){
  const x=j%width*tile,y=(i*h+Math.floor(j/width))*tile
  c.fillStyle=i?'#617269':'#102326'
  c.fillRect(x,y,tile,tile)
  const sprite=await loadImage(Buffer.from(vector(d,name)))
  c.drawImage(sprite,x,y,tile,tile)
 }
 writeFileSync(output,sheet.toBuffer('image/png'))
}
const sample=['power_05','auto_01','drink_01','drink_02','clinic_05','clinic_07','carry_01','carry_02','carry_03','ranged_01']
if(process.argv[2]==='--sample')await proofs(sample.map(k=>catalog.get(k)),process.argv[3])

if(process.argv[2]==='--proof')await proofs([...catalog.values()].filter(d=>d.detail),process.argv[3])
if(process.argv[2]==='--all')await proofs([...catalog.values()],process.argv[3])

if(process.argv[2]==='--write'){
 const registry=JSON.parse(readFileSync('assets.json'))
 const metadata={version:1,source:'tools/draw-items.mjs',reference:'AfterSignal_Prompt.md §18',
  rights:'Original procedural SVG for Rotline',credit:'Rotline · Codex',palette:1,units:'svg',size:128,
  poses:{icon:{pivot:[64,64],display:48},floor:{pivot:[64,86],display:24}},columns:20,sprites:{}}
 for(const [index,d] of [...catalog.values()].entries()){
  const entry=metadata.sprites[d.id]={index,material:d.tag,collision:'sim',grip:[64,66]}
  for(const pose of ['icon','floor']){
   const path='assets/svg/items/'+d.id+'/'+pose+'/main.svg'
   const raw=vector(d,pose)+'\n'
   const sha256=createHash('sha256').update(raw).digest('hex')
   mkdirSync(dirname(path),{recursive:true})
   writeFileSync(path,raw)
   registry[path]={source:'tools/draw-items.mjs',rights:'original',sha256}
   entry[pose]=path
  }
 }
 writeFileSync('assets/svg/items.json',JSON.stringify(metadata,null,1)+'\n')
 writeFileSync('assets.json',JSON.stringify(registry,null,2)+'\n')
 console.log(catalog.size,'предметов по два SVG')
}
