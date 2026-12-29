import fs from 'node:fs'
let seed=87
const rand=()=> (seed=seed*16807%2147483647)/2147483647
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
let svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#385158"/><stop offset=".38" stop-color="#de8860"/><stop offset=".6" stop-color="#ffc579"/><stop offset="1" stop-color="#152a32"/></linearGradient>
<filter id="n"><feTurbulence baseFrequency=".48" numOctaves="3" stitchTiles="stitch"/></filter>
<g id="fir"><path d="M-3 0V-40L-44 -30 -21 -65 -37 -58 -16 -101 -28 -91 -10 -134 -16 -130 0 -190 17 -120 9 -125 30 -83 16 -90 39 -48 22 -61 45 -22 3 -40V0Z"/></g></defs>
<path fill="url(#sky)" d="M0 0H1600V900H0Z"/><circle cx="1190" cy="368" r="141" fill="#ffdf94"/>
${repeat(48,i=>`<path fill="#49373b" opacity=".14" d="M${rand()*1600} ${rand()*405}l${100+rand()*380} -10 -80 15Z"/>`)}
${repeat(3,j=>`<path fill="${['#a46452','#724b43','#493c3b'][j]}" d="M0 700${repeat(45,i=>'L'+i*39+' '+(380+j*54+Math.sin(i*.48)*45+rand()*42))}V700Z"/>`)}
${repeat(34,i=>`<g transform="translate(${620+i*31} ${430+rand()*115})" fill="#293236"><path d="M0 0h52v200H0zM5 0v-8h23v8"/>${repeat(20,k=>`<rect x="${4+k%4*12}" y="${7+Math.floor(k/4)*17}" width="6" height="9" fill="${rand()<.1?'#dc9755':'#20292b'}"/>`)}</g>`)}
<g stroke="#29292b" fill="none" stroke-width="5"><path d="M920 585L955 129 990 585 M928 486L980 410 938 341 967 276 946 228 961 191 950 167 M982 486L930 410 972 341 943 276 964 228 949 191 960 167 M955 130V78M931 176H979M925 211H985"/><path stroke-width="1.5" d="M955 127L720 569M955 127L1190 569"/><circle cx="955" cy="78" r="6" fill="#ff6239" stroke="none"/><g stroke="#ffc28c" stroke-width="3">${repeat(3,i=>`<path d="M${930-i*17} ${53-i*14}q${-21-i*12} ${25+i*14} 0 ${50+i*28} M${980+i*17} ${53-i*14}q${21+i*12} ${25+i*14} 0 ${50+i*28}"/>`)}</g></g>
<path fill="#162428" d="M0 480L1020 573 1600 490V900H0Z"/>
${repeat(110,i=>`<use href="#fir" fill="#162428" transform="translate(${rand()*1600} ${590+rand()*48}) scale(${.25+rand()*.65})"/>`)}
<path fill="#384040" d="M1080 571L1140 571 1600 900H310Z"/><path fill="#d39760" d="M1103 577l-26 20h13l17 -20M1057 614l-48 38h23l36 -38M963 692L820 812H880L995 692"/>
<g stroke="#101c20" fill="none"><path stroke-width="14" d="M1400 628L1370 192M1310 238L1430 226M1240 595L1230 403M1208 416H1252"/><path stroke-width="3" d="M1620 40Q1480 249 1370 219Q1310 402 1230 415L1165 546M1620 87Q1480 273 1320 238Q1310 433 1210 416L1160 550"/></g>
${repeat(28,i=>`<use href="#fir" fill="#0d191c" transform="translate(${i<15?rand()*740:1490+rand()*210} ${690+rand()*150}) scale(${1+rand()*2.9})"/>`)}
<g transform="translate(1130 615)"><ellipse cx="70" cy="142" rx="162" ry="24" fill="#182326"/><path fill="#10191c" d="M-34 124V35L4 -17 168 -23 212 -8 223 122 210 132V149H181V135H58V149H23V126H9V139H-21V125Z"/><path fill="#6c5341" d="M-30 37L6 -11 60 0 60 120 -30 105Z"/><path fill="#172427" d="M-24 36L6 -6 15 -4 13 44ZM19 -3L54 4 54 49 18 44Z"/><path fill="#283336" d="M68 1L204 -4 214 113 69 117Z"/><path fill="#111b20" d="M76 11H133V53H76ZM141 9H197V52H141Z"/><path fill="#ed6338" d="M68 78H79V102H68ZM203 76H214V100H203Z"/><path fill="#ffcd84" d="M-30 66L-22 70V86L-30 82Z"/><path fill="#ffd288" opacity=".23" d="M-30 66L-420 128 -106 140 -30 82Z"/></g>
<rect width="1600" height="900" filter="url(#n)" opacity=".14"/></svg>`
fs.writeFileSync('cover.svg',svg)
