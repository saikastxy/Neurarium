// Single-line icons sized on a 24 pt grid.
const d={
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 7l-3 7-7 3 3-7z',
  library:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.84Q12 12.3 12 14M12 17v.3',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  arrow:'M4 12h16m-6-6 6 6-6 6', ne:'M5 19 19 5M7 5h12v12',
  down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  clear:'M4 6h16M10 3h4M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M5 5l14 14M5 19 19 5',
  sliders:'M3 7h5m4 0h9M3 17h10m4 0h4M8 4h4v6H8zM13 14h4v6h-4z',
  view:'M12 2 22 7.5v10L12 23 2 17.5v-10zM2 7.5 12 13 22 7.5M12 13v10',
  shade:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 2v20m3-19v18m3-17v16m2.6-13v10',
  focus:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  shrink:'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',
  frame:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  label:'M3 3h9l10 10-9 9L3 12zM9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 6v4',
  check:'m4 12 5 5L20 6',
  layers:'M2 7 12 2l10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  path:'M2 14l5-5 6 6 8-8m-6 0h6v6',
  nodes:'M2 6h5v5H2zM17 3h5v5h-5zM11 16h5v5h-5zM7 8l10-2m2 2-4 8m-4 1-6-6',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.5',
  eye:'M1.5 12Q12-4 22.5 12 12 28 1.5 12M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  cognition:'M12 2 3 7v10l9 5 9-5V7zM12 7l-4.5 2.5v5L12 17l4.5-2.5v-5zM12 7V2m-4.5 12.5L3 17m13.5-2.5L21 17',
  decision:'M12 22v-7l7-7V3m-4 4 4-4 4 4M12 15 5 8V3m-4 4 4-4 4 4',
  action:'M4 21 14 3l7 18-9-5z',
  book:'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  play:'M7 4 20 12 7 20z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',
  reset:'M4 11a8 8 0 1 1 1.5 6M4 5v6h6'
}
export function icon(id,size=18){
  return '<svg class="icon" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(['play','pause'].includes(id)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+d[id]+'"/></svg>'
}
