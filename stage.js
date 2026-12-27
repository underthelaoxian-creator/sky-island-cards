export function stageSpec(w,h){
 const aspect=w/h
 if(w<1190||h<690){
  const shape=aspect<.78?'tall':aspect<1.23?'square':'wide'
  const [width,height]=shape==='tall'?[510,920]:shape==='square'?[820,745]:[935,570]
  return {shape,width,height,compact:true}
 }
 if(aspect<.78)return {shape:'tall',width:800,height:1420}
 if(aspect<1.26)return {shape:'square',width:1060,height:1060}
 return {shape:'wide',width:1440,height:900}
}
export function fitScale(w,h,width,height){
 return Math.min(w/width,h/height)
}
export function mountStage(main){
 const viewport=main.parentElement
 if(!viewport)return ()=>{}
 let frame=0
 function fit(){
  if(main.classList.contains('titleScreen')){
   main.removeAttribute('data-shape')
   main.style.removeProperty('--zoom')
   return
  }
  const w=viewport.clientWidth,h=viewport.clientHeight
  if(!w||!h)return
  const {shape,width,height,compact=false}=stageSpec(w,h)
  if(main.dataset.shape!==shape||main.dataset.compact!==String(compact)){
   main.dataset.compact=String(compact)
   main.dataset.shape=shape
   main.style.setProperty('--canvas-width',width+'px')
   main.style.setProperty('--canvas-height',height+'px')
  }
  // Measure untransformed layout, including wrapped descriptions and UI font fallback.
  const scale=fitScale(w,h,Math.max(width,main.scrollWidth),Math.max(height,main.offsetHeight,main.scrollHeight))
  main.style.setProperty('--zoom',String(scale))
 }
 function schedule(){
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;fit()})
 }
 const observer=new ResizeObserver(fit)
 observer.observe(viewport)
 observer.observe(main)
 window.addEventListener('resize',schedule)
 document.fonts?.ready.then(schedule)
 main.addEventListener('load',schedule,true)
 return fit
}
