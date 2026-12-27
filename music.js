import {asset} from './preload.js?v=29'
const track = document.createElement('audio')
track.src = asset('sky-voyage.mp3')
track.loop = true
track.preload = 'none'
track.volume = .28
const key = 'sky.music.enabled'
let enabled = true, unlocked = false, failed = false
try { enabled = localStorage.getItem(key) !== 'off' } catch {}
function paint(){
 const button=document.querySelector('[data-music]')
 if(!button)return
 button.setAttribute('aria-pressed',String(enabled))
 button.title=failed?'重试播放《云海启程》':enabled?'暂停《云海启程》':'播放《云海启程》'
 button.setAttribute('aria-label',button.title)
 button.textContent=failed?'重试':enabled?'♫':'♫̸'
}
function sync(){
 paint()
 if(!enabled || document.hidden || !unlocked)return track.pause()
 if(track.paused)track.play().catch(e=>{
  if(e.name!=='AbortError'){failed=true;paint()}
 })
}
document.addEventListener('click',e=>{
 const toggle=e.target.closest('[data-music]')
 if(toggle){
  enabled=failed||!enabled
  failed=false
  try{localStorage.setItem(key,enabled?'on':'off')}catch{}
 }else if(unlocked)return
 unlocked=true
 sync()
},true)
document.addEventListener('visibilitychange',sync)
window.addEventListener('pagehide',()=>track.pause())
window.addEventListener('pageshow',sync)
new MutationObserver(paint).observe(document.querySelector('main'),{childList:true})
paint()
