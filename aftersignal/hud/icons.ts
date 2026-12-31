// Original Rotline field-kit pictograms. Native hard facets, dark seams and
// warm metal / desaturated cloth, not generic line icons or external glyphs.
const art={
 hp:'<path fill="#ce9a7d" d="M3 7 8 4l4 4 4-4 5 3v7l-9 8-9-8Z"/><path fill="#f0cab0" d="M10 8h4v4h4v3h-4v4h-4v-4H6v-3h4Z"/>',
 energy:'<path fill="#cfb482" d="m12 2-7 12h6l-1 8 9-13h-7l2-7Z"/><path fill="#f1dbab" d="m12 2-7 12 4-2 5-10Z"/>',
 water:'<path fill="#789b97" d="M12 2 4 13v5l4 4h8l4-4v-5Z"/><path fill="#b3ccc0" d="m12 5-6 9v3l3 3h2l-3-4 1-4Z"/>',
 food:'<path fill="#ab9670" d="M4 7 8 4h10l3 4v11l-4 3H7l-4-4Z"/><path fill="#ddc39a" d="M8 5h10l2 3-5 3H5Z"/><path fill="#73866f" d="M8 13h9v5H8Z"/>',
 alertness:'<path fill="#a5ab91" d="M2 12 8 6h8l6 6-6 6H8Z"/><path fill="#4d706c" d="M9 8h6l3 4-3 4H9l-3-4Z"/><path fill="#e3d2a4" d="M11 9h2v6h-2Z"/>',
 cold:'<path fill="#b4c7c1" d="M10 2h4v7l5-4 3 4-6 3 6 3-3 4-5-4v7h-4v-7l-5 4-3-4 6-3-6-3 3-4 5 4Z"/>',
 hot:'<path fill="#c88b55" d="M10 3h4v11l3 3v3l-5 2-5-2v-3l3-3Z"/><path fill="#e7bc87" d="M11 5h2v11l2 2-3 2-3-2 2-2Z"/><path fill="none" d="M17 5l3-2m-3 6h4m-4 4 3 2"/>',
 wet:'<path fill="#8eaaa1" d="M3 10 6 5h10l5 5v4H3Z"/><path fill="#b7d1ca" d="m7 15-3 5 3 2 3-2Zm10 0-3 5 3 2 3-2Z"/>',
 pain:'<path fill="#b7836c" d="m4 8 5-5 5 5 6-2-1 7 3 5-7 2-5-3-6 1 2-6Z"/><path fill="none" d="m10 6 3 5-3 3 3 4"/>',
 panic:'<path fill="#d0b27d" d="M11 2h2l9 18H2Z"/><path fill="#3e5147" d="M11 8h2v6h-2Zm0 8h2v2h-2Z"/>',
 morale:'<path fill="#9baa87" d="M4 4h16v16H4Z"/><path fill="#3e5147" d="M7 8h3v3H7Zm7 0h3v3h-3Z"/><path fill="none" d="m7 17 5-3 5 3"/>',
 dirt:'<path fill="#8c7c5b" d="m3 8 5-4 7 1 5 4-1 7-6 5-7-2-4-5Z"/><path fill="#c1ad82" d="m7 8 4 2-2 3-4-2Zm9 4 3 1-1 4-4-2Z"/>',
 load:'<path fill="#a68c66" d="M3 10h18v11H3Z"/><path fill="#c5ae7f" d="M8 4h8l3 6H5Z"/><path fill="none" d="M7 13h10m-10 4h10"/>',
 group:'<path fill="#adbd9e" d="M9 3h6v6H9ZM6 11h12v10H6Z"/><path fill="#c5ad7e" d="M2 6h5v5H2Zm-1 7h5v7H1Zm16-7h5v5h-5Zm1 7h5v7h-5Z"/>',
 kit:'<path fill="#84917a" d="M4 7 8 3h9l4 5v13H3V8Z"/><path fill="#c5b38a" d="M4 8h17v6H4Z"/><path fill="#54685c" d="M7 14h11v6H7Zm2-9h7v2H9Z"/><path fill="#e6d5a9" d="M10 12h4v5h-4Z"/>',
 health:'<path fill="#a69d83" d="M3 7h18v14H3Z"/><path fill="#d3bc94" d="M8 4h8v3H8ZM4 7h16v4H4Z"/><path fill="#b96f5a" d="M10 10h4v3h3v4h-3v3h-4v-3H7v-4h3Z"/>',
 journal:'<path fill="#8b785a" d="M5 2h15v20H5L2 19V5Z"/><path fill="#e3d2a7" d="M7 4h11v15H7Z"/><path fill="none" d="M10 8h5m-5 4h5m-5 4h4M4 6v12"/>',
 map:'<path fill="#d4c29c" d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3Z"/><path fill="#7f947c" d="m9 4 6 3v12l-6-3Z"/><path fill="none" d="m4 15 6-5 5 4 5-6"/><path fill="#c58b59" d="M17 5h4v4h-4Z"/>'
} as const
export type FieldIcon=keyof typeof art
export function fieldIcon(name:FieldIcon){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
 svg.setAttribute('class','field-icon')
 svg.innerHTML='<g stroke="#263c36" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round">'+art[name]+'</g>'
 return svg
}
