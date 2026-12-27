import {asset,preload} from './preload.js?v=29'
let assetsReady=typeof Image==='undefined'
import {goal,orderInfo,chapters,lessonStep,questions,advanced,practiceGoal} from './tutorial.js?v=24'
let lesson=null
import {mountStage} from './stage.js?v=20'
import {catalog} from './catalog.js'
const $=s=>document.querySelector(s),main=$('main'),dialog=$('dialog'),wait=$('#wait')
const fitStage=mountStage(main)
const colors=['红','绿','蓝','紫'],paint=['#a94838','#39845e','#366eae','#84579c']
const titles={Opening:'选择四张起始牌',Camp:'选择传送驻地',Draft:'派遣队伍',Response:'战斗响应',Effect:'卡牌效果',Economy:'经营领地',Overflow:'弃置法术',Report:'本轮战报',End:'王选落幕'}
const key='sky.web06.history'
const ids=new Set(),hidden=new Set(),land=new Map()
let atTitle=true
let v,w,history=[],pending,busy=false,mode='',color=0,group=0,deck=[],page=0
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(text,cmd,cls='')=>'<button class="'+cls+'" data-c="'+cmd+'">'+esc(text)+'</button>'
function randomSeed(previous=history[0]?.seed){
 const bytes=new Uint32Array(1)
 globalThis.crypto.getRandomValues(bytes)
 const seed=1+bytes[0]%2147483646
 return seed===previous?seed%2147483646+1:seed
}
function start(seed=1){return [{op:'new',seed}]}
function fail(s){if(!v)globalThis.bootError?.(s);busy=false;wait.hidden=true;document.body.classList.remove('busy');$('#notice').textContent=s+'。可刷新续局或选择新对局。'}
let timer
function connect(inPage=false){
 clearTimeout(timer)
 w?.terminate()
 wait.textContent=inPage?'正在切换到页面内运行…':'正在载入游戏规则…'
 globalThis.bootStatus?.(wait.textContent)
 let current
 function fallback(reason){
  if(w!==current)return
  clearTimeout(timer)
  if(inPage){w=null;return fail(reason)}
  connect(true)
  w.postMessage(pending)
 }
 if(inPage){
  current={terminate(){},async postMessage(batch){
   try{
    const {run}=await import('./engine.js?v=27')
    if(w!==current)return
    let data
    for(const command of batch){
     data=JSON.parse(run(JSON.stringify(command)))
     if(data.error)break
    }
    current.onmessage({data})
   }catch(e){fallback(String(e))}
  }}
 }else{
  try{current=new Worker('./boot.js?v=27',{type:'module'})}catch{return connect(true)}
 }
 w=current
 const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>{current.terminate();w=null;fail('规则加载长时间无响应，请重试')},100000)}
 arm()
 current.onerror=e=>fallback(e.message||'规则载入失败')
 current.onmessage=({data})=>{
  if(current!==w)return
  if(data.progress){arm();globalThis.bootStatus?.(data.progress);return}
  clearTimeout(timer)
  if((data.fatal||data.error)&&loading&&restoreFailed())return
  if(data.fatal)return fallback(data.fatal)
  if('replay' in data){if(replaying&&!busy&&data.replay===viewIndex)replayFrame(data);return}
  if('preview' in data)return markTiles(data)
  busy=false;wait.hidden=true;document.body.classList.remove('busy')
  if(data.error&&pending.length!==history.length+1)return fail(data.error);if(data.error&&!v)return fail(data.error);if(data.error){$('#msg').textContent=data.error;return}
  if(loading?.record.phase&&(loading.record.phase!==data.phase||loading.record.step!==data.step)&&restoreFailed())return
  if(lesson&&pending.length===history.length+1){
   const goal=practiceGoal(v,pending.at(-1))
   if(goal!==undefined)lesson.done.add(goal)
  }
  const restored=loading
  loading=null
  if(restored)order=[...new Set(restored.record.order)]
  replaying=false
  recordChanges(!restored&&pending.length===history.length+1&&pending.at(-1).op!=='new'?v:null,data)
  actorChoice=-1;practice=null;blueprint=0;validTiles=null;panels=[];history=pending;v=data;camp=-1;finalPage=0;showReport=false;inspected=0
  if(v.phase==='End')inspected=[...v.seats].filter(s=>s.Hp>0).sort((a,b)=>b.Score+b.FinalBonus-a.Score-a.FinalBonus||b.Hp-a.Hp)[0]?.Id??0
  for(const r of v.Results)for(const k of [...r.Sent,...r.Tired,...r.Hunters,...r.Recovered]){
   if(!v.defs[k]){const code=deckCode(k),d=catalog[code];if(d)v.defs[k]={name:d.name,code,detail:d.text}}
  }
  if(!lesson&&!restored?.returning)try{localStorage.setItem(key,JSON.stringify(history))}catch{$('#notice').textContent='无法保存网页进度'}
  ids.clear();hidden.clear();land.clear();group=0
  mode='';target='';focus='';group=0;color=0;arrange();if(!restored?.returning)remember()
  if(restored)restoreDraft(restored.record.draft)
  if(restored?.recoveredAuto)$('#notice').textContent='自动进度无法读取，已另存原数据。可从读取菜单选择其他存档。'
  if(!restored&&history.at(-1)?.op==='undo')$('#notice').textContent='已撤回上一条指令。'
  if(restored?.recovering)$('#notice').textContent='读取失败，已恢复切换前的对局。'
  if(v.phase==='Draft')v.Ready.forEach(k=>ids.add(k))
  const changed=lastScreen!==v.phase
  if(changed||restored)for(const k in panelPages)panelPages[k]=0
  render();showChanges()
  if(changed||restored)hideHint()
 }
}
function send(c,reset=false){
 if(busy)return
 busy=true;document.body.classList.add('busy');$('#notice').textContent=''
 if(reset){pending=c;if(!w||c.length!==1||c[0].op!=='new')connect();wait.hidden=false}else pending=[...history,c]
 w.postMessage(reset?c:[c])
}

let target='',focus='',zones=false,order=[],drag=null,filter='R',viewIndex=0
const names=['我方','苍林','澄湾','月庭'],roman=['Ⅰ','Ⅱ','Ⅲ'],edge=[[246,324,394,463,531,625],[209,282,357,428,499,570,642],[169,245,319,392,463,535,607,677],[131,207,282,355,427,498,570,640,712],[94,169,244,318,391,464,537,605,674,748],[131,206,281,354,427,500,571,641,711],[169,244,317,390,463,537,608,679],[207,280,354,427,501,573,643],[238,317,390,463,537,610]]
const groups=()=>[0,1,2].map(g=>[...land].filter(([k,t])=>t.group===g)).filter(a=>a.length).map(a=>({Keys:a.map(([k])=>k),Color:a[0][1].color}))
const regular=()=>v.phase==='Economy'&&!v.Pending&&v.Left>0&&!v.Choosing&&!v.kinds.includes('弃牌')
function arrange(){order=[...order.filter(i=>v.hand.includes(i)),...v.hand.filter(i=>!order.includes(i))]}
const def=i=>v.defs[i]||{},name=i=>def(i).name||'未知',row=a=>'<div class="row">'+a+'</div>'
let revision=0,blueprint=0,validTiles=null,quickTimer,dragMark
const planFor=id=>v.kinds.map((k,j)=>k==='建造'&&v.optionIds[j]===id?j:-1).filter(j=>j>=0)
function status(id){
 const d=def(id),a=catalog[d.code],offer=v.offers[id]
 if(offer&&regular())return '招募 '+offer.price+' 金'+(offer.reason?' · '+offer.reason:' · 可招募')
 if(d.building&&order.includes(id))return '需要 '+d.level+' 芯材 · '+colors[d.hue]+'色 '+d.level+' 格'+(v.Pending?' · 可选 '+planFor(id).length+' 块':' · 普通指令后可建造')
 if(v.buildings.some(b=>b.Source===id))return v.buildings.find(b=>b.Source===id).Status
 if(v.Spells.includes(id))return (a?.window||'法术')+' · '+(v.Actions.some(x=>x.Source===id)?'可发动':'当前不可发动')
 if(v.Army.includes(id))return '战力 '+d.power+(d.bonus?' · 永久加成 '+signed(d.bonus):'')+' · '+(v.Tired.includes(id)?'休整中':v.Used.includes(id)?'已清剿':'就绪')
 return ''
}
function cardFace(id,action,hand){
 const d=def(id),a=catalog[d.code]||{}
 if(!d.code)return ''
 const hire=action==='hire'&&d.unit
 const building=hand&&v.Pending&&d.building&&planFor(id).length
 const discard=hand?v.kinds.findIndex((k,j)=>k==='弃牌'&&v.optionIds[j]===id):-1
 const op=discard>=0?'decide':building?'blueprint':hire||action&&action!=='hire'?'select':'view'
 const selected=building?blueprint===id:op==='select'&&ids.has(id)
 const tags=[]
 if(action==='visit')tags.push((selected?'✓ ':'')+'战力 '+d.power+' · 下轮休整')
 if(hire&&mode==='hire'&&v.offers[id])tags.push((selected?'✓ ':'')+v.offers[id].price+' 金 · '+colors[d.hue]+d.level)
 if(discard>=0)tags.push('点击弃置')
 if(action==='keep'&&selected)tags.push('✓ 已选')
 if(d.bonus&&v.Army.includes(id))tags.push('战力 '+d.power+' ('+signed(d.bonus)+')')
 if(v.Impulse[id]!==undefined)tags.push('冲动 · 第 '+v.Impulse[id]+' 轮到期')
 if(v.Tired.includes(id))tags.push('休整')
 if(v.Used.includes(id))tags.push('已清剿')
 if(id%1000>=100&&id%1000<103)tags.push('升阶 Ⅲ')
 if(building)tags.push('可建造')
 const sale=hire&&v.offers[id]&&v.offers[id].price<a.cost
 if(sale&&mode!=='hire')tags.push('折后 '+v.offers[id].price+' 金')
 const img=deck.includes(d.code)?'<img draggable=false src="'+asset('Faces/'+d.code+'.webp')+'" alt="'+esc(d.name)+'">':esc(d.detail)
 return '<div data-id="'+id+'" class="card '+(newCards.has(id)&&Date.now()-changesAt<550?'enterCard ':'')+(selected?'selected':'')+'" '+(hand?'draggable=true':'')+'><button class=pic aria-label="'+esc(d.name+' '+status(id))+'" data-c="'+op+':'+(discard>=0?discard:id)+'">'+img+'</button>'+btn('⤢','view:'+id,'zoom')+(tags.length?'<span class="tag '+(building||sale?'good':'')+'">'+tags.join(' · ')+'</span>':'')+(action==='send'&&d.hidden&&ids.has(id)?btn(hidden.has(id)?'已潜伏':'潜伏','hide:'+id,hidden.has(id)?'on':''):'')+'</div>'
}
function cards(list,action='',cls='cards'){
 return '<div class="'+cls+'">'+list.map(i=>cardFace(i,action,list===order)).join('')+'</div>'
}
function showHint(t){
 const tip=$('#hovercard')
 if(!tip||!t.isConnected||dialog.open||busy||drag!==null)return
 const id=Number(t.dataset.id),d=def(id),a=catalog[d.code]
 if(!a)return
 const rect=t.getBoundingClientRect()
 tip.innerHTML='<img src="'+asset('Faces/'+d.code+'.webp')+'" alt=""><div><b>'+esc(d.name)+'</b><p>'+esc(status(id))+'</p>'+esc(a.text||a.keys?.join(' · ')||a.meta)+'</div>'
 tip.hidden=false
 tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,rect.left+rect.width/2-tip.offsetWidth/2))+'px'
 tip.style.top=Math.max(8,rect.top>tip.offsetHeight+12?rect.top-tip.offsetHeight-7:Math.min(innerHeight-tip.offsetHeight-8,rect.bottom+7))+'px'
}
function hideHint(){clearTimeout(quickTimer);const h=$('#hovercard');if(h)h.hidden=true}
function markTiles(data){
 if(data.revision!==revision||busy)return
 if('Power' in data){planPanel(data);$('#msg').textContent=data.Error;return}
 $('#msg').textContent=data.preview
 if(['map','visit','hire'].includes(mode)){
  const cmd=mode==='map'?'land':mode
  const button=$('[data-c="'+cmd+'"]')
  if(button)button.disabled=!data.ok
  validOrder=data.ok?revision:-1
  if(mode==='visit'&&$('#raidPower')&&v.map.find(t=>t.Key===target)?.raid){
   $('#raidPower').textContent='清剿战力 '+data.strength+' / '+data.need+'　·　剩余 '+data.reserve+' 人　·　全员主战 '+data.before+' → '+data.after
  }
 }
 if(mode!=='map'||!data.valid)return
 validTiles=new Set(data.valid)
 main.querySelectorAll?.('.tile').forEach(t=>t.classList.toggle('possible',validTiles.has(t.dataset.c.slice(5))))
 const note=$('#landnote');if(note)note.textContent=data.hint

}
function remember(){if(lesson||loading?.returning)return;try{localStorage.setItem(key+'.order',JSON.stringify(order))}catch{}}
let exactTerm='',cardType='',termQuery='',matches=[],panels=[]
function rememberPanel(){
 if(!dialog.open)return
 panels.push({focus:document.activeElement?.dataset?.c,html:$('#detail').innerHTML,style:dialog.className,top:dialog.scrollTop,filter,query,page,exactTerm,cardType,termQuery,matches,activeCode})
 if(panels.length>32)panels.shift()
}
function goBack(){
 const state=panels.pop()
 if(!state)return dialog.close()
 ;({filter,query,page,exactTerm,cardType,termQuery,matches,activeCode}=state)
 $('#detail').innerHTML=state.html
 dialog.className=state.style
 dialog.scrollTop=state.top
 restoreFocus(dialog,state.focus)
}
function panelBack(){return btn(panels.length?'返回上页':'返回对局','panelBack')}
function glossary(){
 const terms=Object.entries(v.tips).filter(([k,t])=>t&&(k+' '+t).includes(termQuery))
 const items=terms.map(([k,t])=>{
  const count=deck.filter(c=>catalog[c].keys?.includes(k)).length
  return '<section class=word><div class=spread><h3>'+esc(k)+'</h3>'+(count?btn('相关卡牌 · '+count,'keyword:'+k):'')+'</div><p>'+esc(t)+'</p></section>'
 }).join('')
 modal('能力词典 · '+terms.length+' 条','<div class=tools><input id=termInput placeholder="搜索词条或释义" value="'+esc(termQuery)+'">'+btn('查词','termSearch')+btn('全部','termClear')+panelBack()+'</div><div class=terms>'+(items||'<p>没有匹配的词条。</p>')+'</div>')
}
function spellBook(tab='held'){
 const ready=v.Actions.map((a,n)=>({...a,n}))
 const tabs=row([['held','法术书 '+v.Spells.length+' / '+v.Capacity],['ready','可用能力 '+ready.filter(a=>!def(a.Source).building).length],['build','建筑能力 '+v.buildings.length]].map(([k,t])=>btn(t,'spellTab:'+k,k===tab?'gold':'')).join(''))
 const list=tab==='held'?v.Spells:tab==='build'?v.buildings.map(b=>b.Source):[...new Set(ready.filter(a=>!def(a.Source).building).map(a=>a.Source))]
 const body=list.map(id=>{
  const d=def(id),a=catalog[d.code],info=v.spellInfo[id]
  const legal=ready.filter(x=>x.Source===id)
  const building=v.buildings.find(b=>b.Source===id)
  const detail=building?'地块 '+building.Plot+' · '+roman[d.level-1]+' 级 · '+building.Status:info?[info.gate,info.window,info.reason].filter(Boolean).join(' · '):status(id)||'可发动'
  const title=a?.name||legal[0]?.Label||name(id)
  const art=a?'<button class=spellArt data-c="view:'+id+'"><img src="'+asset('Faces/'+d.code+'.webp')+'" alt="'+esc(title)+'"></button>':''
  const actions=practice?'':building&&legal.length?btn(d.code==='RH3'?'选择费用':legal.length>1?'选择目标':'发动','abilityOptions:'+id,'gold'):legal.map(x=>btn(x.Label,'castPreview:'+x.n,'gold')).join('')
  return '<article class=spellEntry>'+art+'<div><b>'+esc(title)+'</b><p>'+esc(detail)+'</p><small>'+esc(a?.text||a?.note||'')+'</small><div class=tools>'+(a?btn('查看卡面','view:'+id):'')+actions+'</div></div></article>'
 }).join('')
 modal('法术与能力',tabs+'<p>'+(tab==='build'?'金币 '+v.seats[0].Gold+'　芯材 '+v.seats[0].Wood+'　·　主动能力不消耗行动。':practice?'试排期间仅可查看。':'共鸣力显示为已有 / 需要。同色驻地和领地提供共鸣，达到门槛且时机、目标符合时才能施法。施法不扣共鸣，也不占用招募容量。')+'</p>'+(body||'<p class=empty>'+({held:'尚未持有法术',ready:'当前没有可发动的能力',build:'尚未建造建筑'})[tab]+'</p>')+row(btn('能力词典','glossary')+panelBack()))
}
function actionNote(action){
 const s=v.seats[0],code=def(action.Source).code,k=action.Target
 if(code==='RH3'){
  const wood=action.Tag==='stationWood'
  return '支付后　金币 '+(s.Gold-Number(!wood))+'　芯材 '+(s.Wood-Number(wood))+'　·　本轮不能再次发动'
 }
 if(code==='RH2')return '金币 '+s.Gold+' → '+(s.Gold-1)+'　生命 '+s.Hp+' → '+(s.Hp+1)
 if(code==='RH5')return '本轮重新激活冲锋，正面参战时战力 +'+def(k).level
 if(code==='GE1')return '永久战力 '+def(k).power+' → '+(def(k).power+2)
 if(k>=1000&&def(k).code)return name(k)+'　·　副本 '+(k%1000+1)+'　'+(catalog[def(k).code]?.meta||'')
 return v.spellInfo[action.Source]?.gate||''
}
function abilityOptions(id){
 const opts=v.Actions.map((a,n)=>({...a,n})).filter(a=>a.Source===id)
 if(!opts.length||practice)return
 if(opts.length===1)return castPreview(opts[0].n)
 modal(name(id)+' · '+(def(id).code==='RH3'?'选择费用':'选择目标'),'<p>金币 '+v.seats[0].Gold+'　芯材 '+v.seats[0].Wood+'　·　确认前不扣费</p><div class=optionList>'+opts.map(x=>'<button data-c="castPreview:'+x.n+'"><b>'+esc(x.Label)+'</b><small>'+esc(actionNote(x))+'</small></button>').join('')+'</div>'+panelBack())
}
function castPreview(n){
 const action=v.Actions[n]
 if(!action||practice)return
 const id=action.Source,a=catalog[def(id).code],k=action.Target
 const targetCard=k>=1000&&def(k).code?btn('目标 · '+name(k),'view:'+k):''
 const note=actionNote(action),info=v.spellInfo?.[id]
 modal(v.phase==='Response'?'确认响应':'确认发动','<div class=breakdown><b>'+esc(a?.name||action.Label)+'</b>'+(info?'<p>'+esc(info.gate)+' · '+esc(info.window)+' · '+esc(info.reason)+'</p>':'')+'<p>'+esc(action.Label)+'</p>'+esc(a?.text||'')+'</div>'+(note?'<p class=castNote>'+esc(note)+'</p>':'')+row((a?btn('查看卡面','view:'+id):'')+targetCard+btn('返回','panelBack')+btn('确认发动','pick:'+(v.labels.length-v.Actions.length+n),'confirm')))
}
function explorePanel(){
 const rank=v.Orders.indexOf('探索')+1
 const opts=v.kinds.map((k,i)=>k==='探索'?i:-1).filter(i=>i>=0)
 const text=['从普通牌库抓一张牌。','直接抓一张，或从至多三张不同名的常规牌中发现一张。','先抓一张，再从至多三张不同名的常规牌中发现一张。'][rank-1]
 const buttons=opts.map(i=>btn(v.optionIds[i]===-2?'发现 · 至多三选一':rank===3?'抓牌并发现':'直接抓一张','pick:'+i,'gold')).join('')
 modal('探索 '+roman[rank-1],'<div class=breakdown><b>牌库 '+v.DeckCount+'　·　手牌 '+v.hand.length+' / 8　·　剩余行动 '+v.Left+'</b><p>'+text+'</p></div><p>'+(opts.length?'看牌后无法撤销。手牌超过 8 张时须选择弃置。':'普通牌库已空。')+'</p>'+row(btn('取消','panelBack')+buttons))
}
function pickPanel(){
 const overflow=v.phase==='Overflow',title=overflow?'法术超过容量 · 选择弃置':v.Choosing&&v.phase==='Economy'?'探索 · 发现常规牌':v.prompt||'选择效果'
 const items=overflow?v.Spells.map(id=>({Id:id,Label:name(id),Detail:status(id)})):v.phase==='Economy'?v.Display.map(id=>({Id:id,Label:name(id)})):v.picks
 const dropping=overflow||/弃置|弃掉|弃牌/.test(title),discover=title.includes('发现')
 const content=items.map((a,i)=>{
  const id=a.Id,d=def(id),card=deck.includes(d.code)
  const index=overflow?v.kinds.findIndex((k,j)=>k==='弃法'&&v.optionIds[j]===id):v.phase==='Economy'?v.kinds.findIndex((k,j)=>k==='选展示'&&v.optionIds[j]===id):i
  const action=dropping?'选择弃置':discover?'选择此牌':'选择'
  return '<article class="pickItem '+(card?'':'plainChoice')+'">'+(card?'<button class=pickArt data-id="'+id+'" data-c="decide:'+index+'"><img src="'+asset('Faces/'+d.code+'.webp')+'" alt="'+esc(name(id))+'"></button>':'')+'<div><b>'+esc(a.Label)+'</b><p>'+esc(a.Detail||catalog[d.code]?.meta||'')+'</p>'+row((card?btn('卡面','view:'+id):'')+btn(card?action:'选择此项','decide:'+index,card&&dropping?'discardBtn':'confirm'))+'</div></article>'
 }).join('')
 return '<section class="paper decisions"><div class=spread><h2>'+esc(title)+'</h2><b>手牌 '+v.hand.length+' / 8　法术 '+v.Spells.length+' / '+v.Capacity+'</b>'+btn('对照手牌','compareHand')+'</div><p>'+(discover?'选择一张加入手中。':dropping?'确认前可返回改选。':'选择一项后核对效果。')+'</p><div class="pickGrid '+(items.length<=3?'few':'')+'">'+content+'</div></section>'
}
function decide(i){
 const item=v.phase==='Effect'?v.picks[i]:null
 const id=item?.Id??v.optionIds[i],title=v.prompt||v.labels[i]
 const discard=['弃牌','弃法'].includes(v.kinds[i])||/选择弃置/.test(title)
 const label=id===-1&&item?.Label==='放弃'?'确认放弃':discard?'确认弃置':title.includes('发现')||v.kinds[i]==='选展示'?'确认取牌':'确认选择'
 modal(label,'<div class=breakdown>'+esc(title)+'<p><b>'+esc(item?.Label||name(id))+'</b></p>'+esc(item?.Detail||catalog[def(id).code]?.meta||'')+'</div>'+row(btn('返回改选','panelBack')+(def(id).code?btn('查看卡面','view:'+id):'')+btn(label,'pick:'+i,discard?'discardBtn':'confirm')))
}
function view(code,d,id=0){
 const a=catalog[code]||{},related=(a.links||[]).filter(c=>deck.includes(c))
 activeCode=code
 const hints=(a.keys||[]).map(k=>'<section class=word><div class=spread><h3>'+esc(k)+'</h3>'+btn('相关卡牌','keyword:'+k)+'</div>'+esc(v.tips[k]||'')+'</section>').join('')
 const meta=d?.detail?.split('\n')[0]||a.meta||a.type
 const caption=id&&v.spellInfo[id]?v.spellInfo[id].gate+' · '+v.spellInfo[id].reason:id?status(id):''
 const text=[a.window,a.text,a.note].filter(Boolean).join('　')
 const links=related.map(c=>'<button class=linked data-c="linked:'+c+'"><b>'+esc(catalog[c].name)+'</b>　'+esc(catalog[c].text||catalog[c].meta)+'</button>').join('')
 const art=deck.includes(code)?'<div><button class=artlink data-c="art:'+code+'"><img class=large src="'+asset('Faces/'+code+'.webp')+'" alt="'+esc(a.name)+'"></button>'+btn('欣赏原画','art:'+code,'artbtn')+'</div>':''
 const pos=id?-1:matches.indexOf(code)
 const browse=pos<0?'':'<div class="spread browsing">'+(pos?btn('‹ 上一张','browse:'+(pos-1)):'<span></span>')+'<b>'+(pos+1)+' / '+matches.length+'</b>'+(pos+1<matches.length?btn('下一张 ›','browse:'+(pos+1)):'')+'</div>'
 modal(d?.name||a.name||code,browse+'<div class="cardinfo">'+art+'<div><b>'+code+'　'+esc(meta)+'</b>'+(caption?'<p class=caption>'+esc(caption)+'</p>':'')+'<p class=detail>'+esc(text)+'</p>'+hints+links+row(btn('能力词典','glossary')+btn('返回','backCard','confirm'))+'</div></div>')
 dialog.className='focusCard'
}
const panelPages={army:0,building:0,magic:0,troop:0}
function pageGroup(key,items,size,paintItem){
 const count=Math.max(1,Math.ceil(items.length/size))
 const current=panelPages[key]=Math.min(count-1,Math.max(0,panelPages[key]))
 const controls=count===1?'':'<div class=groupPager>'+btn('‹','groupPage:'+key+':'+((current+count-1)%count))+'<span>'+(current+1)+' / '+count+'</span>'+btn('›','groupPage:'+key+':'+((current+1)%count))+'</div>'
 return {controls,content:items.map((id,n)=>'<div class=groupItem'+(Math.floor(n/size)===current?'':' hidden')+'>'+paintItem(id)+'</div>').join('')}
}
function ability(build){
 const list=build?v.buildings.map(b=>b.Source):[...new Set([...v.Spells,...v.Actions.map(a=>a.Source).filter(i=>!def(i).building)])]
 const ready=list.filter(id=>v.Actions.some(a=>a.Source===id))
 const rows=pageGroup(build?'building':'magic',list,3,id=>{
 const d=def(id)
 const options=v.Actions.filter(a=>a.Source===id)
 const choices=options.length?btn(d.code==='RH3'?'选择费用':options.length>1?'选择目标':'发动','abilityOptions:'+id,'gold'):''
 const label=(build?'地块 '+v.buildings.find(b=>b.Source===id).Plot+' · ':'')+(status(id)||'可发动')
 return '<div class="abilityRow"><button class=compact data-c="view:'+id+'">'+(deck.includes(d.code)?'<img src="'+asset('Faces/'+d.code+'.webp')+'">':'')+'<span><b>'+esc(name(id))+'</b><br><small>'+esc(label)+'</small></span></button>'+choices+'</div>'
 })
 return '<div class="paper ability"><h3>'+(build?'建筑能力':'法术与能力')+'　'+ready.length+' / '+list.length+'</h3>'+btn(build?'建筑列表':'法术书',build?'spellTab:build':'spells')+(rows.content||'<div class=empty>'+(build?'尚未建造建筑':'暂无可用法术')+'</div>')+rows.controls+'</div>'
}

function map(opening=false){
 const svg=v.map.map(t=>{
  const [q,r]=t.Key.split(',').map(Number),j=r+4,k=q+Math.min(4,j),l=edge[j][k],h=edge[j][k+1],x=(l+h)/2,y=74+52*j
  const tip=n=>edge[n]?.reduce((a,b)=>Math.abs(b-x)<Math.abs(a-x)?b:a)??x
  const points=[[h,y-17],[h,y+17],[tip(j+1),y+35],[l,y+17],[l,y-17],[tip(j-1),y-35]].join(' ')
  const owned=Object.hasOwn(v.Land,t.Key),plot=v.Plots.find(p=>p.Keys.includes(t.Key)),chosen=land.get(t.Key)
  const homeTile=t.Type==='驻'&&['Opening','Camp'].includes(v.phase)
  const fill=homeTile&&camp>=0?paint[camp]:chosen?paint[chosen.color]:owned?paint[v.Land[t.Key]]:zones?t.Peak?'#1a324c':paint[t.Theme]||'#36634c':null
  const fits=!!blueprint&&planFor(blueprint).some(j=>plot?.Keys.includes(v.targets[j]))
  const live=v.Pending&&v.targets.some((k,j)=>k===t.Key&&v.kinds[j]==='访问')
  const label=homeTile?(camp<0?'驻地':colors[camp]+'色驻地'):fits?'建造':chosen?'区'+(chosen.group+1):plot?.Building>=1000?name(plot.Building):t.Site?(t.Site.Completed?'已完成':(zones?t.Site.Name:(t.raid?'⚔ '+t.Site.Threshold:t.Site.Threshold>0?'繁 '+t.Site.Threshold:t.Site.Name))):owned?(colors[v.Land[t.Key]]||'驻')+'地':t.Peak?'':zones||mode==='map'?t.Price+'金':''
  const style=(fits||live?'stroke:#ffde87;stroke-width:5;fill:#ffda7e;fill-opacity:.45;':fill?'fill:'+fill+';fill-opacity:'+(chosen?.75:.46)+';':'')+(focus===t.Key||chosen||homeTile?'stroke:#ffdf83;stroke-width:5;':'')
  return '<g tabindex="0" role="button" class="tile" data-c="tile:'+t.Key+'"><title>'+esc(t.Site?t.Site.Name+' · '+t.Site.Note:t.Key+' · '+t.Price+' 金')+'</title><polygon class="'+(newPlots.has(t.Key)&&Date.now()-changesAt<800?'settled':'')+'" points="'+points+'" style="'+style+'"/><text x="'+x+'" y="'+(y+21)+'">'+esc(label)+'</text></g>'
 }).join('')
 return '<div class=map><div class=mapTools>'+btn('据点一览','sites')+btn(zones?'领地':'分区','zones')+'</div><div class=mapInfo hidden></div><svg viewBox="0 0 820 660" preserveAspectRatio="none">'+svg+'</svg>'+(opening?'':btn(v.log.at(-1)||'查看记录','logs','feed')+'<div class=piles>'+btn('牌库 '+v.DeckCount,'pile')+btn('坟场 '+v.Discard.length,'discard','gold')+'</div>')+'</div>'
}
function icon(k){return '<img class=ico alt="" src="'+k+'.svg">'}
function orderButton(a,i,c){
 const {label,effect}=orderInfo(v,a)
 const next=[a,...v.Orders.filter(x=>x!==a)]
 return '<button data-c="'+c+'" title="使用后　'+next.map((x,j)=>roman[j]+x).join('　')+'。指令强度不同，效果不同。">'+icon(a)+label+' '+a+'<small>'+effect+'</small></button>'
}
function troops(){
 const group=pageGroup('troop',v.Army,8,id=>{
 const d=def(id),state=v.Tired.includes(id)?'休整':v.Used.includes(id)?'已清剿':''
 return '<button data-id="'+id+'" data-c="view:'+id+'" aria-label="'+esc(d.name+' '+status(id))+'" class="'+(state?'spent':'')+'"><img src="'+asset('Art/'+d.code+'.webp')+'" alt=""><b>'+d.power+'</b><span>'+esc(d.name)+'</span>'+(state?'<em>'+state+'</em>':'')+'</button>'
 })
 return '<div class=troops>'+group.content+'</div>'+group.controls
}
// Keep title placement with the menu even when the tab still has an older stylesheet.
const titleStyle=`<style>
/* Title illustration has its own shaded foreground for the menu. */
main.titleScreen{position:fixed;inset:0;isolation:isolate;display:flex;width:100%;height:100%;max-width:none;margin:0;padding:0;overflow:hidden;background:#101c35;align-items:center;justify-content:flex-start}
main.titleScreen .coverArt{position:absolute;inset:0;width:100%;object-fit:cover;z-index:-3;height:100%;object-position:50% 50%}
main.titleScreen::before{content:"";position:absolute;inset:0;z-index:-2;background:linear-gradient(90deg,#06192da6,transparent 50%)}
.royal{width:43%;text-align:center;color:#ffe4a0;text-shadow:0 2px 6px #051529;font:600 min(1.45vw,3vh) KaiTi,serif}
.royal h1{font:bold min(5vw,10vh) STKaiti,KaiTi,serif;color:#fff4cd;letter-spacing:.03em;margin:.2em 0 .65em}
.royal nav{display:flex;flex-direction:column;width:69%;margin:auto}
.royal nav button{position:relative;border:0;border-radius:0;border-top:1px solid #edd39270;background:linear-gradient(90deg,transparent,#071c33aa,transparent);font:600 min(2vw,4.8vh) STKaiti,KaiTi,serif;letter-spacing:.16em;color:#fff4d5;text-shadow:0 2px 4px #061427;box-shadow:none;padding:.4em 0;min-height:2.2em}
.royal nav button:last-child{border-bottom:1px solid #edd39270}
.royal nav button:disabled{color:#c3c7c9;opacity:.68}
.royal nav button:enabled:is(:hover,:focus-visible){color:#ffe094;background:linear-gradient(90deg,transparent,#80451abf,transparent);outline:0}
.royal button:enabled:is(:hover,:focus-visible)::before{content:"◆";position:absolute;left:8%;font-size:.72em;top:32%}
.royal small{display:block;font:.56em system-ui;letter-spacing:.05em}
@media(max-aspect-ratio:1/1){
 main.titleScreen{align-items:end;justify-content:center}
 main.titleScreen .coverArt{height:100%;object-position:70% center}
 main.titleScreen::before{background:linear-gradient(0deg,#0b1b30de 5%,#0b1b3088 40%,transparent 61%)}
 .royal{width:92%;font-size:min(4vw,2vh);margin-bottom:4vh}
 .royal h1{font-size:min(10vw,5vh);margin:.12em 0 .24em}
 .royal nav button{font-size:min(5vw,2.8vh)}
}
</style>`
function canResume(){
 return !!v&&(history.length>1||ids.size>0||history[0].seed!==0)
}
function intro(){
 modal('新手教学 · 初登浮空岛','<div class=breakdown><h3>游戏目标 · 凑齐 100 分</h3><p>每点繁荣 1 分，每点功勋 3 分。<br><b>基础分 = 繁荣 × 1 + 功勋 × 3</b></p><p>例如，70 繁荣加 10 功勋就是 100 分。达到目标会触发终局，存活队伍加上成就分后比较总分。</p></div><p>在同一局里学习施法、开垦、访问、招募、建造和战斗。完成五道结业挑战后，可以从第二轮继续玩到终局。</p><p>练习使用固定牌序，不写入存档。退出或刷新会结束练习。</p>'+row(btn('返回主页','panelBack')+btn('开始练习','beginLesson','gold')))
}
function beginLesson(){
 const prior=lesson?.prior||snapshot()
 lesson={prior,switched:false,free:false,q:0,seen:new Set(),done:new Set()}
 if(dialog.open)dialog.close()
 atTitle=false;order=[];panels=[];clear()
 send(start(2),true)
}
function currentStep(){return lessonStep(v,{ids,camp,mode,land,switched:lesson.switched,seen:lesson.seen})}
function lessonBar(){
 const exit=btn('退出教学','exitLesson')
 if(lesson.free)return '<header><b>自由练习 · 不存档</b>'+btn('进阶目标 '+lesson.done.size+' / 4','handbook','gold')+btn('法术书','spells')+btn('词典','glossary')+btn('规则','rules')+btn('战场','arena')+btn('撤回','undo')+(practice?btn('返回领地','leavePractice'):'')+exit+'</header>'
 const {n,text,targets}=currentStep()
 const selectors=targets.map(c=>'main [data-c="'+c+'"]').join(',')
 return '<style>'+selectors+'{outline:3px solid #ffce48!important;outline-offset:-2px;box-shadow:0 0 9px #f9a125}'+
 (targets[0].startsWith('tile:')?selectors+' polygon{fill:#ffcd39!important;stroke:#fff!important;stroke-width:5px!important}':'')+'</style>'+
 '<header class=coach><b>'+n+' / '+chapters.length+'　'+chapters[n-1]+'</b><span role=status>'+esc(text)+'</span>'+
 (n===10?btn('结业挑战','quiz','gold'):'')+btn('提示','hint')+exit+'</header>'
}
function quiz(answer){
 const pos=lesson.q
 if(pos>=questions.length)return modal('教学完成 · 王选启程','<p>你已完成首轮经营、战斗和五道挑战。正式对局中，可以用右键查看卡面，在记录中复盘，或在揭晓前试排队伍。</p>'+row(btn('返回主页','finishLesson')+btn('继续自由练习','freeLesson','gold')))
 const [correct,title,options,why]=questions[pos]
 const hit=answer===correct
 modal('结业挑战　'+(pos+1)+' / '+questions.length,'<h3>'+title+'</h3>'+options.map((t,j)=>'<p>'+btn(t,'answer:'+j,hit&&j===correct?'gold':'')+'</p>').join('')+
 (answer===undefined?'':'<div class=breakdown>'+ (hit?'答对了。':'再想想。')+why+'</div>')+(hit?row(btn(pos===questions.length-1?'完成教学':'下一题','nextQuestion','gold')):''))
}
function handleLesson(command,op,i){
 if(op==='exitLesson'){modal('退出教学？','<p>练习进度不会保留，原对局不受影响。</p>'+row(btn('继续练习','panelBack')+btn('重新练习','retryLesson')+btn('退出到主页','finishLesson')));return true}
 if(op==='finishLesson'){
  const record=lesson.prior
  dialog.close();lesson=null;atTitle=true;panels=[];clear();loading={record,returning:true}
  send(record.history,true);return true
 }
 if(op==='retryLesson'){beginLesson();return true}
 if(['save','load','read','restore','write','overwrite','fresh','restart','title','enter','newRandom','tutorial','beginLesson'].includes(op))return true
 if(op==='handbook'){
  const tip=v.Actions.length?'当前有可发动的能力，打开法术书查看。':v.kinds.includes('建造')?'现在可以建造，试试点击手牌里的图纸。':v.Pending?'查看当前附加行动，优先检查据点。':'目标可以分多轮完成。先准备手牌、领地与部队。'
  modal('自由练习 · 进阶目标','<div class=breakdown>'+tip+' 仅记录亲手完成的操作，AI 代走不计。</div>'+
   advanced.map(([name,guide],j)=>'<h3>'+(lesson.done.has(j)?'✓ 已完成　':'◇　')+name+'</h3><p>'+guide+'</p>').join('')+row(btn('返回练习','panelBack')))
  return true
 }
 if(lesson.free)return false
 const {n,text,targets}=currentStep()
 if(op==='hint'){modal(chapters[n-1],'<p>'+esc(text)+'</p><p>点击金色描边的目标。右键可查看卡牌详情。按 Esc 关闭弹窗。</p>'+row(btn('知道了','panelBack')));return true}
 if(dialog.open){
  if(n===3&&op==='castPreview'&&v.Actions[i]?.Tag==='RE1')return false
  if(n===3&&op==='pick'&&v.kinds[i]==='发动')return false
  if(n===3&&command==='site:2,-2')return false
  if(n===4&&op==='blueprint'&&v.optionIds[v.kinds.indexOf('建造')]===i)return false
  if(n===4&&op==='pick'&&v.kinds[i]==='建造')return false
 }
 if(n===10){
  if(op==='quiz'){quiz();return true}
  if(op==='answer'){lesson.correct=i===questions[lesson.q]?.[0];quiz(i);return true}
  if(op==='nextQuestion'&&lesson.correct){lesson.correct=false;lesson.q++;quiz();return true}
  if(op==='freeLesson'&&lesson.q===questions.length){dialog.close();lesson.free=true;render();return true}
 }
 if(targets.includes(command)){
  if(command==='spellTab:build'){lesson.seen.add('tower');render()}
  if(!(op==='spells'&&n===3)&&['income','merit','spells','inspect'].includes(op)){
   lesson.seen.add(op)
   if(op!=='inspect')render()
  }
  if(op==='job')lesson.switched=true
  return false
 }
 if(dialog.open&&op==='pick'&&n===3&&v.phase==='Effect'&&i!==0)return true
 if(dialog.open&&op==='pick'&&((n===5&&v.phase==='Economy'&&v.kinds[i]==='探索')||v.phase==='Effect'))return false
 if(dialog.open&&['spellTab','tasks','merit','income'].includes(op))return false
 if(['view','face','panelBack','backCard','art','returnArt','linked','keyword','handScroll'].includes(op))return false
 const note=main.querySelector?.('.coach span')
 if(note)note.textContent='请先操作金色目标。'+text
 return true
}
const musicToggle='<button type="button" data-music aria-label="背景音乐" title="背景音乐">♫</button>'
function titleScreen(){
 const ready=!!v&&assetsReady,started=canResume()
 main.className='titleScreen'
 fitStage()
 lastScreen='Title'
 main.innerHTML=titleStyle+(ready?musicToggle:"")+'<img class=coverArt src="kingdom-title.webp" alt="" fetchpriority=high>'+
 '<section class=royal><div>✦　王 选 争 夺 赛　✦</div><h1>浮空岛上动物牌</h1>'+
 (ready?'<nav>'+btn('新游戏',started?'fresh':'newRandom')+
 btn('读取存档','load')+btn('新手教学','tutorial')+btn('王选卡册','book')+btn('游戏规则','rules')+'</nav>':'<p id="loadingText" role="status">正在读取卡册…</p>')+'</section>'
}
function scoreLine(){
 const s=v.seats[0]
 return '<div class=scoreLine><b>目标 100 分</b><span>'+icon('bud')+'繁荣 '+s.Prosperity+' × 1　+　'+icon('medal')+'功勋 '+s.Merit+' × 3　=　<strong>'+s.Score+' 分</strong></span></div>'
}
function nav(){
 if(lesson)return lessonBar()

 

 if(practice)return '<header><b>浮空岛上动物牌</b>'+btn('返回领地','leavePractice','gold')+btn('词典','glossary')+btn('规则','rules')+btn('卡册','book')+'</header>'
 return '<header><button class=homeLink data-c="title" title="返回游戏主页">⌂　主页</button>'+btn('王选卡册 · 116','book','frame')+btn('⚔ 查看战场 · '+v.Arena,'arena','frame')+btn('法术书 '+v.Spells.length+'/'+v.Capacity,'spells')+btn('记录','logs')+btn('词典','glossary')+btn('规则','rules')+btn(v.undo?'↶ 撤回'+({land:'开垦',hire:'招募'}[history.at(-1)?.op]||''):'↶ 撤回','undo',v.undo?'gold':'')+btn(zones?'原画':'分区','zones')+btn('地图与行动','guide')+btn('保存','save')+btn('读取','load')+btn('重开','fresh')+'</header>'
}
const msg='<div id=msg aria-live=polite></div>'
let camp=-1
function campOptions(){
 return '<div class=spread><h3>驻地颜色</h3><small>手牌中的同色生物</small></div><div class=camps>'+colors.map((c,i)=>{
  const count=v.hand.filter(id=>def(id).unit&&def(id).hue===i).length
  return '<button style="--hue:'+paint[i]+'" data-c="camp:'+i+'" aria-pressed="'+(camp===i)+'"><b>'+(camp===i?'✓ ':'')+c+'色</b>生物 '+count+' 张</button>'
 }).join('')+'</div><div class=breakdown>首轮再抓 1 张普通牌，共 5 张手牌。另获 1 张随机'+(camp<0?'同':colors[camp])+'色法术。</div>'
}
function opening(){
 const o=v.phase==='Opening',t=v.map.find(t=>t.Key===(focus||'0,0')),s=v.seats[0]
 const info=t.Type==='驻'?'免费驻地提供 1 点同色容量，不能建造。':describeTile(t.Key)
 const units=[...ids].filter(id=>def(id).unit)
 const tally='<div class=keepCount><b>生物 '+units.length+'　图纸 '+(ids.size-units.length)+'</b>'+colors.map((c,i)=>'<span style="border-color:'+paint[i]+'">'+c+' '+units.filter(k=>def(k).hue===i).length+'</span>').join('')+'</div>'
 const controls=o?'<button data-c="clear" '+(ids.size?'':'disabled')+'>清空选择</button><button class=confirm data-c="keep" '+(ids.size===4?'':'disabled')+'>保留四张，选择驻地　›</button>':
 btn('查看公开弃牌','discard:0')+'<button class=confirm data-c="settle" '+(camp<0?'disabled':'')+'>'+(camp<0?'请先选色':'确认'+colors[camp]+'色驻地，进入领地　›')+'</button>'
 return '<div class="desk openingDesk"><div>'+map(true)+'<div class="info paper"><div class=spread><h3>'+esc(t.Site?.Name||(t.Type==='驻'?'中央传送驻地':t.Peak?'山湖':'可开垦地格'))+'</h3>'+v.map.length+' 格 / '+t.Key+'</div>'+esc(info)+'</div><div class="info dark"><div class=spread><h3>四席初始指令</h3>每轮 4 动 · '+s.Gold+' 金 · '+s.Wood+' 芯材</div><div class=orders>'+v.Orders.map((a,i)=>orderButton(a,i,'guide')).join('')+'</div></div></div>'+
 '<div class="opening paper"><div class=spread><h2>'+(o?'选择起手牌':'选择驻地颜色')+'</h2><b>'+(o?'第一步　·　已选 '+ids.size+' / 4':'第二步　·　已保留 4 张')+'</b></div><p>'+(o?'前四张是生物，接着三张是图纸，最后一张随机。点击留牌，右键看详情。':'对照保留的生物选择颜色，确认前可随时改选。')+'</p>'+cards(o?v.Candidates:v.hand,o?'keep':'')+(o?tally:campOptions())+
 '<div class=bottom><div class=spread><span>'+(o?'其余四张将公开弃置。':'驻地免费，提供 1 点同色容量，不能建造。')+'</span>'+btn('查看成就','tasks')+'</div>'+msg+row(controls)+'<small>一号地图　·　牌序 '+history[0].seed+'</small></div></div></div>'
}
function publicPile(seat,page=0){
 const pile=v.seats[seat].publicPile,pages=Math.max(1,Math.ceil(pile.length/6))
 const nav=row(names.map((n,i)=>btn(n+' '+v.seats[i].publicPile.length,'discard:'+i,i===seat?'gold':'')).join(''))
 const list=pile.slice(page*6,page*6+6).map(({code,source})=>'<button class=pileItem data-c="pileCard:'+code+':'+seat+':'+page+'"><img src="'+asset('Faces/'+code+'.webp')+'" alt=""><b>'+esc(catalog[code]?.name||code)+'</b><small>'+esc(source)+'</small></button>').join('')
 modal('公开弃牌 · '+pile.length+' 张',nav+'<div class=pileGrid>'+(list||'暂无公开弃牌')+'</div><div class=spread>'+(page?btn('上一页','discard:'+seat+':'+(page-1)):'')+'<span>'+(page+1)+' / '+pages+'</span>'+(page+1<pages?btn('下一页','discard:'+seat+':'+(page+1)):'')+'</div>')
}
function choices(skip=[]){return v.labels.map((l,i)=>skip.includes(v.kinds[i])?'':btn(l,'pick:'+i,v.kinds[i]==='换轮'?'confirm':'')).join('')}
function scoreboard(){
 return '<div class="paper standings"><div class=spread><b>先手 · '+names[v.Leader]+'</b>'+btn('详情','arena')+'</div><table><thead><tr><th>候选人<th>生命<th>战力<th>名次<th>功勋</thead><tbody>'+v.seats.map((s,i)=>{
 const r=v.Ranking.find(a=>a.Seat===i)
 return '<tr><td>'+'<button data-c="seat:'+i+'"><img class=ico alt="" src="ui_badge'+i+'.webp"> '+names[i]+'</button>'+'</td><td>'+s.Hp+'</td><td>'+(r?.Power??'–')+'</td><td>'+(r?.Place??'–')+'</td><td>'+s.Merit+'</td></tr>'
 }).join('')+'</tbody></table></div>'
}
function progressPanel(op){
 const s=v.seats[0],next=v.incomeSteps.find(t=>t.p>s.Prosperity)
 const tabs=row([['income','繁荣收入'],['merit','功勋奖励'],['tasks','成就任务']].map(([id,t])=>btn(t,id,id===op?'gold':'')).join(''))
 if(op==='income')return modal('繁荣 '+s.Prosperity+' · 每轮 '+v.income+' 金',tabs+
 '<p>再获得 '+(next.p-s.Prosperity)+' 繁荣，每轮收入可升至 '+next.gold+' 金。每轮另得 1 芯材。</p><div class=steps>'+
 v.incomeSteps.map(t=>'<div class="'+(t.gold===v.income?'current':'')+'">'+t.p+' 繁荣<b>'+t.gold+' 金'+(t.gold===v.income?' · 当前':'')+'</b></div>').join('')+'</div>')
 if(op==='tasks')return modal('成就任务',tabs+v.Achievements.map((a,n)=>'<p>'+esc(name(a))+' · 当前 '+v.Progress[n]+'</p>'+cards([a])).join(''))
 const direct=v.kinds.includes('调令')
 return modal('个人功勋 '+s.Merit+' · '+esc(v.MeritStatus),tabs+
 '<p>每档每局只领一次。下轮开始时，从低到高领取已达标的奖励。</p>'+
 [[1,'调令','普通行动前，可将一条指令移至Ⅲ。可保留，使用一次，不耗行动。'],
 [3,'发现一张牌','轮初抓牌后，从至多三张不同名的常规牌中选一张。'],
 [5,'金币','获得 3 枚金币。'],
 [7,'选择法术颜色','从法术库尚有的颜色中选一种，随机抓一张该色法术。空库跳过。']].map(([n,title,desc])=>{
 const state=v.Prize>=n?n===1&&direct?'已领 · 可使用':'已领':v.phase==='End'||s.Hp<=0?'已结束':s.Merit>=n?'待领':'还差 '+(n-s.Merit)+' 勋'
 return '<section class="prize '+(state==='待领'?'current':'')+'"><div class=spread><b>'+n+' 勋　'+title+'</b><strong>'+state+'</strong></div>'+desc+(n===1&&direct?row(choose('调令')):'')+'</section>'
 }).join(''))
}
function tracks(){
 const s=v.seats[0],start=Math.max(0,v.incomeSteps.findIndex(t=>t.gold===v.income)-7)
 const prizes={1:'调令',3:'发现',5:'+3 金',7:'选色法术'}
 function stop(n,label,op,current,claimed=false){
  const hit=current>=n,active=op==='income'?v.incomeSteps.find(t=>t.p===n)?.gold===v.income:n===Math.min(current,8)
  const state=claimed?'已领':op==='merit'&&label&&hit?'待领':''
  return '<button data-c="'+op+'" class="railStop '+(hit?'lit ':'')+(active?'here ':'')+(label?'marked reward-'+(op==='income'?'gold':n):'')+'" title="'+esc(n+(op==='income'?' 繁荣 · 每轮 ':' 功勋 · ')+label+' '+state)+'"><b>'+n+'</b><span>'+(claimed?'✓':'')+label+'</span></button>'
 }
 const income=v.incomeSteps.slice(start,start+9).map(t=>stop(t.p,t.gold+' 金','income',s.Prosperity)).join('')
 const merit=Array.from({length:9},(_,i)=>stop(i,prizes[i]||'','merit',s.Merit,!!prizes[i]&&v.Prize>=i)).join('')
 return '<div class="paper wide rewardRails"><div class=railTitle>繁荣 '+s.Prosperity+'<small>每轮 '+v.income+' 金</small></div><div class=rail>'+income+'</div>'+btn('收益','income')+
 '<div class=railTitle>功勋 '+s.Merit+'<small>'+(v.kinds.includes('调令')?'调令可用':'个人奖励')+'</small></div><div class=rail>'+merit+'</div>'+btn('任务','tasks')+'</div>'
}
function resources(){
 const s=v.seats[0]
 return '<div class=paper><div class=stats>'+['金币','芯材','繁荣','领地','就绪战力'].map((t,i)=>'<div>'+t+'<b>'+icon(['coin','wood','bud','hex','sword'][i])+[s.Gold,s.Wood,s.Prosperity,Object.keys(v.Land).length,v.Ready.reduce((n,k)=>n+def(k).power,0)][i]+'</b></div>').join('')+'</div><p>共鸣容量　可用 / 总量</p>'+row(colors.map((c,i)=>'<span class=chip style="background:'+paint[i]+'">'+icon(['flame','leaf','drop','star'][i])+' '+v.capacity[i]+'/'+Object.values(v.Land).filter(a=>a===i).length+'</span>').join(''))+'</div>'
}
let validOrder=-1
const partColors=[0,0,0]
function recruitSummary(){
 const chosen=[...ids]
 return '<div class=capacityCheck>'+colors.map((c,i)=>{
  const used=chosen.filter(id=>def(id).hue===i).reduce((n,id)=>n+def(id).level,0)
  return '<span class="'+(used>v.capacity[i]?'short':'')+'" style="border-color:'+paint[i]+'">'+c+' '+used+' / '+v.capacity[i]+'</span>'
 }).join('')+'</div><small>所需 / 可用容量　·　'+esc(chosen.length?unitNames(chosen):'选择下方生物')+'</small>'
}
const confirmOrder=(cmd,label)=>'<button disabled class=confirm data-c="'+cmd+'">'+label+'</button>'
const palette=()=>'<div class=paints>'+colors.map((c,i)=>{
 const plan=v.Orders[2]==='开垦'&&order.some(k=>def(k).building&&def(k).level===3&&def(k).hue===i)
 return '<button style="--paint:'+paint[i]+'" aria-pressed="'+(color===i)+'" data-c="color:'+i+'">'+(color===i?'✓ ':'')+c+(plan?' Ⅲ':'')+'</button>'
}).join('')+'</div>'
const buildIds=()=>order.filter(id=>planFor(id).length)
const canVisit=k=>v.targets.some((key,i)=>k===key&&v.kinds[i]==='访问')
function pendingMenu(){
 const count=v.map.filter(t=>canVisit(t.Key)).length
 const plans=buildIds().length,study=v.kinds.indexOf('研习')
 const options=btn('访问据点 · '+count,'visitList',count?'gold':'')+btn('建造一座 · '+plans,'buildList',plans?'gold':'')
 return '<p>附加行动 · '+(count||plans||study>=0?'任选一项，不再扣行动':'暂无可用项目，可放弃')+'</p>'+row(options)+row((study>=0?btn('研习 · 1 金','pick:'+study,'gold'):'')+choices(['发动','调令','访问','建造','研习']))
}
function visitList(){
 const sites=v.map.filter(t=>t.Site).sort((a,b)=>Number(canVisit(b.Key))-Number(canVisit(a.Key)))
 modal('访问据点 · '+sites.filter(t=>canVisit(t.Key)).length+' 处可用','<div class=siteList>'+sites.map(t=>'<button data-c="site:'+t.Key+'"><span class=spread><b>'+esc(t.Site.Name)+'</b><span>'+(canVisit(t.Key)?t.raid?'可清剿':'可访问':esc(t.visitReason||'不可访问'))+'</span></span><small>'+esc(t.Site.Note)+'</small></button>').join('')+'</div>'+btn('返回','panelBack'))
}
function buildList(){
 const plans=order.filter(id=>def(id).building)
 modal('建造一座 · 选择图纸','<p>驻地不能建造。建筑占用整块同色空地，格数至少达到图纸等级。</p><div class=siteList>'+plans.map(id=>{
  const d=def(id),n=planFor(id).length
  return '<div class=planChoice>'+btn(name(id),'view:'+id)+'<p>'+colors[d.hue]+'色 '+d.level+' 格 · '+d.level+' 芯材</p>'+(n?btn('选择地块 · '+n,'blueprint:'+id,'gold'):v.seats[0].Wood<d.level?'芯材不足':'没有匹配的空地')+'</div>'
 }).join('')+'</div>'+(plans.length?'':'<p>手中没有建筑图纸。</p>')+btn('返回','panelBack'))
}
function buildConfirm(j){
 const id=v.optionIds[j],d=def(id),plot=v.Plots.find(p=>p.Keys.includes(v.targets[j]))
 if(!plot||!planFor(id).includes(j))return
 focus=v.targets[j]
 modal('确认建造 · '+name(id),'<div class=construction>'+cards([id])+'<div><h3>地块 '+plot.Number+' · '+colors[plot.Color]+'色 '+plot.Keys.length+' 格</h3><p>占用整块地　'+esc(plot.Keys.join(' / '))+'</p><div class=breakdown>芯材 '+v.seats[0].Wood+' → '+(v.seats[0].Wood-d.level)+'　·　繁荣 +'+catalog[d.code].pros+esc(v.terrain[j])+'</div><p>'+esc(catalog[d.code].text)+'</p></div></div>'+row(btn('返回选地','panelBack')+btn('确认建造','pick:'+j,'confirm')))
}
function visitPanel(){
 const t=v.map.find(t=>t.Key===target)
 return '<div class=spread><b>'+esc(t.Site.Name)+'</b>'+btn('更换据点','visitList')+'</div><small>'+esc(t.Site.Note)+'</small>'+
 (t.raid?'<div id=raidPower aria-live=polite></div><small>派出后本轮不能主战，下轮休整。清剿后另付金币开垦。</small>'+row(btn('清空','huntNone')+btn('全选','huntAll')+'已选 '+ids.size+' 人'):'<p>当前繁荣 '+v.seats[0].Prosperity+' / '+t.Site.Threshold+'　·　无需派兵</p>')+
 row(btn('取消','cancel')+confirmOrder('visit',t.raid?'确认清剿':'确认访问'))
}
function actions(){
 let body=''
 if(mode==='build')body='<p>'+esc(name(blueprint))+' · '+def(blueprint).level+' 芯材</p><p>点击地图上的金色地块，或在下方选地。</p>'+row(planFor(blueprint).map(j=>btn('地块 '+v.Plots.find(p=>p.Keys.includes(v.targets[j])).Number+v.terrain[j],'buildAt:'+j)).join(''))+row(btn('换图纸','buildList')+btn('取消','cancel'))
 else if(mode==='map')body='<small>已选 '+land.size+' / '+(v.Orders.indexOf('开垦')+1)+' 格 · 亮边可选</small>'+row([0,1,2].slice(0,v.Orders[2]==='开垦'?3:1).map(i=>btn('地块 '+(i+1)+' · '+[...land.values()].filter(x=>x.group===i).length,'group:'+i,i===group?'on':'')).join(''))+palette()+row(btn('取消','cancel')+btn('清空此块','clearPart')+confirmOrder('land','确认开垦'))+'<small id=landnote></small>'
 else if(mode==='visit')body=visitPanel()
 else if(mode==='hire')body='<p>招募 '+v.RecruitRank+' 级 · 已选 '+ids.size+' 名 · 总等级 '+[...ids].reduce((n,id)=>n+def(id).level,0)+'</p>'+recruitSummary()+row(btn('取消','cancel')+confirmOrder('hire','确认招募 · '+ids.size))
 else if(v.Pending&&!v.Choosing&&!v.kinds.includes('弃牌'))body=pendingMenu()
 else if(v.kinds.includes('弃牌'))body='<p>手牌上限 8 张，请点击下方手牌选择弃置。右键可查看详情。</p>'
 else if(regular()){
 
 body='<div class=orders>'+v.Orders.map((a,i)=>orderButton(a,i,a==='探索'?'explore':a==='招募'?'hireTab':'landTab')).join('')+'</div>'+row(choices(['探索','发动','调令']))+row(v.kinds.includes('调令')?btn('调令','direct'):'')
 }else body='<p>'+esc(v.Pending?'选择附加行动或放弃':titles[v.phase])+'</p>'+row(choices(['发动','调令']))
 if(!mode&&!v.Pending&&!v.Choosing){
  const available=(v.Actions.some(a=>v.Spells.includes(a.Source))?btn('施放法术','spells','gold'):'')+(v.Actions.some(a=>def(a.Source).building)?btn('建筑能力','spellTab:build','gold'):'')
  if(available)body+=row(available)
 }
 return '<div class="dark actions"><div class=spread><h3>第 '+v.Round+' 轮</h3>剩余行动 '+v.Left+' / 4</div><div class=budget>'+[0,1,2,3].map(i=>i<v.Left?'<i class=left></i>':'<i></i>').join('')+'</div>'+body+msg+'</div>'
}

function home(){
 const visit=mode==='visit'&&v.map.find(t=>t.Key===target)?.raid,team=visit?v.Ready:order
 return '<div class=desk>'+map()+'<div class=board>'+tracks()+scoreboard()+'<div class=quickRank>'+btn('四席排名 · 生命 '+v.seats[0].Hp,'ranking')+'</div>'+actions()+'<div class=dark><div class=spread><b>我的部队</b>'+btn('战力 '+v.Ready.reduce((n,k)=>n+def(k).power,0)+' · 就绪 '+v.Ready.length+' · 休整 '+v.Tired.length,'seat:0')+'</div>'+(v.Army.length?troops():'<div class=empty>尚未招募生物</div>')+'</div>'+resources()+'</div></div><div class=foot><div class=hand>'+cards(team,visit?'visit':regular()?'hire':'','cards')+'<div class=tools><b>'+(visit?'清剿队伍':'手牌 '+order.length+' / 8')+'</b>'+(visit?'':btn('按颜色整理','sort'))+btn('‹','handScroll:-1')+(visit?'点击选兵 / 滚轮浏览':'拖动排序 / 滚轮浏览')+btn('›','handScroll:1')+btn('AI 代走一步','auto')+'</div></div>'+ability(false)+ability(true)+'</div>'
}
let inspected=0,query='',activeCode='',showReport=false
function formation(i){
 const r=v.Results.find(x=>x.Main.Seat===i)
 if(v.phase==='Draft')return i===0?[...ids]:[]
 return r?.Sent??v.seats[i].Deployment?.Main??[]
}
function unitNames(a){return a?.map(i=>def(i).name||catalog[deckCode(i)]?.name||'衍生生物').join('、')||'无'}
function deckCode(i){return def(i).code||Object.keys(catalog)[Math.floor(i/1000)-1]}
function rankText(r){return r?.Place?(r.Tie?'并列':'')+'第 '+r.Place+' 名':'—'}
function reward(r){
 return [[r.Merit,'功勋'],[r.Gold,'金币'],[r.Wood,'芯材'],[r.Spells,'法术']].filter(([n])=>n).map(([n,t])=>n+' '+t).join(' ＋ ')||'无排名奖'
}
function podium(end){
 return '<div class=podium>'+v.seats.map((s,i)=>{
 const r=v.Ranking.find(a=>a.Seat===i)
 const line=!s.Hp?'已淘汰':end?'终局 '+(s.Score+s.FinalBonus)+' 分':r?'主战 '+r.Power+' · '+rankText(r):v.phase==='Draft'?'秘密派遣':'尚未揭晓'
 return '<button class="'+(inspected===i?'marked':'')+'" data-c="inspect:'+i+'"><span class=spread><b><em style="background:'+paint[i]+'">'+(i+1)+'</em> '+names[i]+'</b>'+line+'</span><span class=spread>生命 '+s.Hp+'　功勋 '+s.Merit+'　繁荣 '+s.Prosperity+'　'+s.Score+' 分</span></button>'
 }).join('')+'</div>'
}
function report(){
 const rows=[...v.Results].sort((a,b)=>a.Main.Place-b.Main.Place)
 const s=v.seats[inspected],a=rows.find(t=>t.Main.Seat===inspected)
 const lines=rows.map(t=>{
 const r=t.Main,i=r.Seat
 return '<button data-c="inspect:'+i+'" class="reportRow '+(i===inspected?'chosen':'')+'"><span><b style="color:'+paint[i]+'">'+names[i]+'</b><b>'+r.Power+'</b><b>'+rankText(r)+'</b><b>'+t.Before+' → '+t.After+'</b><b>'+reward(r)+'</b></span><small>'+unitNames(t.Sent)+'</small></button>'
 }).join('')
 const end=v.phase==='End',r=a?.Main,pursuit=r&&r.Loss>=r.Place?1:0
 const supply=s.Hp<=0?'已淘汰，停止行动':end?'对局结束':'金币 +'+s.supplyGold+'　芯材 +'+s.supplyWood
 const ledger=a?[
 ['主战',reward(r)+(a.Casts?'　施法 '+a.Casts+' 次':'')],
 ['已清剿',unitNames(a.Hunters)],['已入账',a.Hunters.length?a.Site+' · 经营时已入账':'无'],
 ['生产','金币 +'+a.ProductionGold+'　芯材 +'+a.ProductionWood],
 ['下轮休整',unitNames(a.Tired)],['下轮恢复',unitNames(a.Recovered)],['下轮补给',supply],
 ['基础分',s.Prosperity+' 繁荣 ＋ '+s.Merit+' 功勋 × 3 ＝ '+s.Score]
 ].map(([k,val])=>'<dt>'+k+'</dt><dd>'+esc(val)+'</dd>').join(''):'<dd>已淘汰，本轮不结算</dd>'
 const explain=a?'<div class=breakdown><b>'+names[inspected]+'　初始 '+s.Initial+'　修正 '+signed(r.Power-s.Initial)+'　→　'+r.Power+' 战力</b><div>名次伤害 '+(r.Loss-pursuit)+'　追击 '+pursuit+'　→　生命 '+a.After+'</div><small>净修正已包含本场各项影响　·　毒性 '+s.Poison+'　受削 '+s.Cut+'</small></div>':''
 const tabs=v.seats.map(t=>btn(names[t.Id],'inspect:'+t.Id,t.Id===inspected?'gold':'')).join('')
 const next=end?btn('查看记录','logs','gold'):btn('第 '+(v.Round+1)+' 轮 · '+v.seats.filter(t=>t.Hp>0).length+' 席继续　›','pick:'+v.kinds.indexOf('换轮'),'gold')
 return '<div class="front settlement"><section class=paper><div class=spread><h2>'+esc(v.Arena)+'　/　主战战报</h2>'+(end?btn('返回终局','lastReport'):'')+'</div><div class=reportHead><b>候选人</b><b>战力</b><b>名次</b><b>生命</b><b>主战收益</b></div>'+lines+explain+
 (a?.Sent.length?'<div class=spread><b>'+names[inspected]+' · 公开参战成员</b>'+btn('查看阵容','squad')+'</div>':'')+
 '</section><section class=dark><div class=spread><h2>本轮收支</h2>'+row(tabs)+'</div><dl>'+ledger+'</dl>'+(end?'<p>'+achievement(s)+'</p>':'')+row(btn('查看领地','mapView')+next)+'</section></div>'
}
function achievement(s){
 return s.Hp<=0?'已淘汰，不参与排名。':v.seats.filter(t=>t.Hp>0).length===1?'唯一存活，直接获胜。':s.goal?esc(s.goal)+'　＋'+s.FinalBonus+' 分':'本席未计入成就分'
}
let finalPage=0
function finalScore(){
 const total=t=>t.Score+t.FinalBonus
 const sorted=[...v.seats].sort((a,b)=>Number(b.Hp>0)-Number(a.Hp>0)||total(b)-total(a)||b.Hp-a.Hp)
 const place=s=>sorted.findIndex(t=>t.Hp===s.Hp&&total(t)===total(s))+1
 const live=sorted.filter(t=>t.Hp>0)
 const winner=live.filter(t=>place(t)===1).map(t=>names[t.Id]).join('、')
 const s=v.seats[inspected],last=s.finalArmy
 const lines=sorted.map(t=>'<tr data-c="inspect:'+t.Id+'" class="'+(t.Id===inspected?'focused ':'')+(!t.Hp?'out':place(t)===1?'winner':'')+'"><td>'+(t.Hp?place(t):'淘汰')+'</td><td>'+btn(names[t.Id],'inspect:'+t.Id,t.Id===inspected?'gold':'')+'</td><td>'+t.Prosperity+'</td><td>'+3*t.Merit+'</td><td>'+(t.goal?'+'+t.FinalBonus:'—')+'</td><td>'+(t.Hp?total(t):'—')+'</td><td>'+t.Hp+'</td></tr>').join('')
 const pages=Math.ceil(last.length/2)
 finalPage=Math.max(0,Math.min(finalPage,pages-1))
 const paging=pages>1?'<div class="spread paging">'+btn('‹ 上一组','finalPage:'+((finalPage+pages-1)%pages))+'<b>'+(finalPage+1)+' / '+pages+'</b>'+btn('下一组 ›','finalPage:'+((finalPage+1)%pages))+'</div>':''
 return '<div class="dark finish"><div><h2>✧　'+(winner?winner+'　获胜':'平局')+'</h2><p>'+esc(v.End)+'</p><small>'+(live.length>1?'存活队伍按总分排名，同分比较生命。':live.length?'唯一存活的队伍直接获胜。':'所有队伍均已淘汰。')+'</small><table><thead><tr><th>名次<th>队伍<th>繁荣<th>功勋 × 3<th>成就<th>总分<th>生命</thead><tbody>'+lines+'</tbody></table>'+
 row(btn('查看领地','mapView')+btn('末轮战报','lastReport')+btn('重新开局','fresh'))+'</div><div><h3>末轮阵容　/　'+names[inspected]+'　·　'+last.length+' 种</h3>'+
 (last.length?cards(last.slice(finalPage*2,finalPage*2+2),'','finalPair')+paging:'<p class=empty>末轮没有部队</p>')+
 '<p>'+achievement(s)+'</p>'+(s.Hp?'<div class=scoreSum>基础 '+s.Score+' ＋ 成就 '+s.FinalBonus+' ＝ <b>'+total(s)+' 分</b></div>':'')+row(btn('查看记录与回放　›','logs','gold'))+'</div></div>'
}
let practice=null,actorChoice=-1,changes=[],changesAt=0,newCards=new Set(),newPlots=new Set()
const signed=n=>n>0?'+'+n:String(n)
function recordChanges(before,after){
 changes=[];newCards.clear();newPlots.clear()
 if(!before||after.step<=before.step||before.phase==='Opening'||before.phase==='Camp'||wait.hidden===false&&pending?.length===1)return
 const a=before.seats[0],b=after.seats[0]
 for(const [k,title] of Object.entries({Hp:'生命',Gold:'金币',Wood:'芯材',Merit:'功勋',Prosperity:'繁荣'})){
  if(b[k]!==a[k])changes.push([title,b[k]-a[k]])
 }
 for(const id of [...after.hand,...after.Army,...after.Spells,...after.Buildings]){
  if(['hand','Army','Spells','Buildings'].some(k=>after[k].includes(id)&&!before[k].includes(id)))newCards.add(id)
 }
 for(const k of Object.keys(after.Land))if(!Object.hasOwn(before.Land,k))newPlots.add(k)
 for(const p of after.Plots)if(p.Building>=1000&&!before.Buildings.includes(p.Building))p.Keys.forEach(k=>newPlots.add(k))
 changesAt=Date.now()
}
let gainTimer
function showChanges(){
 clearTimeout(gainTimer)
 const el=$('#gains');if(!el)return
 if(changes.length)gainTimer=setTimeout(()=>{el.innerHTML=''},2450)
 el.innerHTML=changes.map(([k,n])=>'<span class="'+(n>0?'plus':'minus')+'">'+k+' '+signed(n)+'</span>').join('')
}
function startPractice(){
 if(v.phase!=='Economy'||practice)return
 practice={members:[...ids],covered:[...hidden],inspect:inspected,hand:main.querySelector?.('.hand .cards')?.scrollLeft||0}
 inspected=0;ids.clear();hidden.clear();v.Ready.forEach(i=>ids.add(i));render()
}
function leavePractice(){
 if(!practice)return
 ids.clear();hidden.clear();practice.members.forEach(i=>ids.add(i));practice.covered.forEach(i=>hidden.add(i))
 const {hand}=practice
 inspected=practice.inspect;practice=null;render()
 const strip=main.querySelector?.('.hand .cards')
 if(strip)strip.scrollLeft=hand

}
function benefits(){
 return '<div class=prizes>'+v.prizes.map((r,i)=>'<div><b>第 '+(i+1)+' 名</b><span>'+reward(r)+'</span><small>生命 −'+r.Loss+'</small></div>').join('')+'</div><small>以上按正战力、无并列计算。正面参战另得 1 功勋。并列降一档领奖，飞行追击可能追加伤害。</small>'
}
let wideArmy=false,approvedPlan=-1
function deploymentCard(id){
 const ready=v.Ready.includes(id),d=def(id)
 const role=!ids.has(id)?0:hidden.has(id)?2:1
 const jobs=['留守','主战','潜伏'].slice(0,d.hidden?3:2)
 const controls=ready?jobs.map((label,j)=>'<button aria-pressed="'+(role===j)+'" data-c="job:'+id+':'+j+'">'+label+'</button>').join(''):'<strong>'+(v.Used.includes(id)?'本轮已清剿':'本轮休整')+'</strong>'
 return '<article class="member '+(!ready?'spent':role===2?'concealed':role?'active':'')+'"><div class=spread><b>⚔ '+d.power+'</b><small data-rest="'+id+'"></small></div>'+cardFace(id,'',false)+'<div class=jobs>'+controls+'</div></article>'
}
function lineup(){
 const arena=Object.values(catalog).find(d=>d.name===v.Arena)
 const rosterGroup=pageGroup('army',v.Army,wideArmy?10:5,deploymentCard)
 const list=v.Army.length?rosterGroup.content:'<p class=empty>暂无部队，本轮可空队派遣。</p>'
 const front=v.Ready.filter(k=>ids.has(k)&&!hidden.has(k))
 const home=v.Ready.filter(k=>!ids.has(k))
 const summary=[['主战',front],['潜伏',[...hidden]],['留守',home]].map(([label,team])=>'<div><b>'+label+' '+team.length+'</b><span>'+esc(unitNames(team))+'</span></div>').join('')
 return '<div class="arena deploy '+(v.Arena==='古钟桥'?'bridge':'')+'"><div class="headline spread"><h2>第 '+v.Round+' 轮　/　'+(practice?'战前预览':'秘密派遣')+'</h2>'+btn(practice?'返回领地 · 剩余 '+v.Left+' 动':'查看领地',practice?'leavePractice':'mapView','gold')+'</div>'+podium(false)+
 '<div class=front><section class=paper><div class=spread><h2>'+esc(v.Arena)+'</h2>'+btn('法术书 '+v.Spells.length,'spells')+'</div>'+
 (wideArmy?'':'<p>'+esc(arena?.text)+'</p><div class=formation>'+summary+'</div>')+
 '<div class="spread dispatchTools"><b>我的部队 · 就绪 '+v.Ready.length+' / '+v.Army.length+'</b>'+row(btn('全部留守','clear')+btn('全员主战','all')+btn('反选','invert')+btn(wideArmy?'收起队伍':'展开队伍','expandArmy'))+'</div>'+
 '<div class="roster '+(wideArmy?'expanded':'')+'">'+list+'</div>'+rosterGroup.controls+'<small>点击卡面查看详情，点击下方按钮分配任务。潜伏只计等级，响应时可全体突袭。至少保留一名正面参战者。</small></section>'+
 '<section class=dark><div class=spread><h2>'+(practice?'试排队伍':'确认阵容')+'</h2><b>主战 '+front.length+'　潜伏 '+hidden.size+'　留守 '+home.length+'</b></div><div id=estimate aria-live=polite>正在计算战力…</div>'+msg+benefits()+
 '<p>'+(practice?'试排不扣行动，不会锁定派遣。':'锁定后不能改派，零战力仍会结算名次伤害。')+'</p>'+row(practice?btn('返回领地','leavePractice','gold'):btn('AI 代走一步','auto')+'<button disabled class=gold data-c="send">锁定并揭晓　›</button>')+'</section></div></div>'
}
function planPanel(data){
 const e=$('#estimate')
 if(!e||!!practice!==data.practice)return
 const lock=$('[data-c="send"]')
 if(lock)lock.disabled=!!data.Error
 approvedPlan=data.Error?-1:revision
 e.innerHTML=data.Error?'':('<div class=might><b>'+data.Power+'</b> 预计主战战力</div><p>下轮休整 '+data.Tired.length+' 人　'+esc(unitNames(data.Tired))+'</p><small>未计揭晓时的随机效果与战斗响应。</small>')
 if(!data.Error)main.querySelectorAll?.('[data-rest]').forEach(el=>{
  const id=Number(el.dataset.rest)
  if(v.Ready.includes(id))el.textContent=data.Tired.includes(id)?'下轮休整':'下轮就绪'
 })
}
function response(){
 const r=v.Ranking.find(r=>r.Seat===inspected),s=v.seats[inspected]
 const ranks=[...v.Ranking].sort((a,b)=>a.Place-b.Place).map(x=>{
  const who=v.seats[x.Seat]
  return '<button data-c="inspect:'+x.Seat+'" class="reportRow '+(inspected===x.Seat?'chosen':'')+'"><span><b style="color:'+paint[x.Seat]+'">'+names[x.Seat]+'</b><b>'+(who.Initial!==x.Power?who.Initial+' → ':'')+x.Power+'</b><b>'+rankText(x)+'</b><b>'+who.Hp+' → '+Math.max(0,who.Hp-x.Loss)+'</b><b>'+reward(x)+'</b></span><small>'+esc(unitNames(formation(x.Seat)))+'</small></button>'
 }).join('')
 const mine=v.Ranking.find(x=>x.Seat===0)
 const outlook=mine?'<div class=outlook>'+[['主战战力',mine.Power],['当前排名',rankText(mine)],['预计生命',v.seats[0].Hp+' → '+Math.max(0,v.seats[0].Hp-mine.Loss)],['主战奖励',reward(mine)]].map(([label,value])=>'<div>'+label+'<b>'+value+'</b></div>').join('')+'</div>':''
 const actions=v.Actions.map((a,n)=>btn((def(a.Source).name?name(a.Source)+' · ':'')+a.Label,'react:'+n,n===actorChoice?'gold':'')).join('')
 const selected=v.Actions[actorChoice]
 const detail=selected?'<div class=castChoice><div class=spread><b>'+esc(def(selected.Source).name||'响应确认')+'</b>'+(def(selected.Source).code?btn('查看卡面','view:'+selected.Source):'')+'</div><p>'+esc(selected.Label)+'</p>'+row(btn('返回','react:-1')+btn('确认响应','pick:'+(v.labels.length-v.Actions.length+actorChoice),'confirm'))+'</div>':''
 return '<div class=front><section class=paper><h2>'+esc(v.Arena)+'　/　当前主战排名</h2><div class=reportHead><b>候选人</b><b>战力</b><b>名次</b><b>预计生命</b><b>预计收益</b></div>'+ranks+'<p>并列降一档领奖，零战力无排名奖。预计生命已计当前飞行追击，后续响应可能改变结果。</p><div class=dark>'+names[inspected]+'　'+(r?'初始 '+s.Initial+'　净变化 '+signed(r.Power-s.Initial)+'　毒性 '+s.Poison+'　受削 '+s.Cut:'未参战')+'</div>'+cards(formation(inspected),'','strip')+'</section><section class=dark><div class=spread><h2>主战响应</h2>'+btn('法术书 '+v.Spells.length+' / '+v.Capacity,'spells')+'</div>'+outlook+'<p>响应顺序　'+v.Sequence.map(i=>names[i]).join(' › ')+'</p><p>连续跳过 '+v.Passed+' 次　·　本席已受削 '+v.Cut+' / 2</p>'+(actions?'<b>可用 '+v.Actions.length+' 项响应</b>':'')+'<div class=responseList>'+(actions||'当前没有可发动的响应')+'</div>'+detail+'<p>'+esc(v.log.at(-1))+'</p>'+row(btn('查看记录','logs')+btn('跳过响应','pick:'+v.kinds.indexOf('跳过'),actions?'':'gold'))+'</section></div>'
}
function previewBattle(){
 if(v.phase==='Economy')return practice?leavePractice():startPractice()
 modal(v.Arena,scoreboard()+benefits()+v.seats.map(s=>'<p>'+names[s.Id]+' · 公开部队 '+unitNames(s.Army)+'</p>').join(''))
}

function battlefield(){
 const p=v.phase,end=p==='End'
 let body=''
 if(p==='Response')body=response()
 else if(end||p==='Report')body=end&&!showReport?finalScore():report()
 else body=pickPanel()
 return '<div class="arena '+(v.Arena==='古钟桥'?'bridge':'')+'"><div class="spread headline"><h2>第 '+v.Round+' 轮　/　'+(showReport?'末轮战报':titles[p])+'</h2>'+msg+'<div>'+btn('查看领地','mapView')+' '+(!end&&p!=='Report'?btn('AI 代走一步','auto'):'')+'</div></div>'+podium(end)+body+'<div class="spread headline"><b>我方　金币 '+v.seats[0].Gold+'　芯材 '+v.seats[0].Wood+'　领地 '+Object.keys(v.Land).length+'　法术 '+v.Spells.length+'</b><b>基础分 '+v.seats[0].Score+' / 100</b></div></div>'
}

let lastScreen=''
function restoreFocus(root,command){
 if(!command||!root.querySelectorAll)return
 const node=[...root.querySelectorAll('[data-c]')].find(el=>el.dataset.c===command&&!el.disabled)
 node?.focus?.({preventScroll:true})
}
function render(){
 if(atTitle)return titleScreen()
 if(!lesson&&['Opening','Camp'].includes(v.phase))try{localStorage.setItem(key+'.draft',JSON.stringify(draftState()))}catch{}
 hideHint();revision++;validTiles=null
 const p=v.phase,screen=practice?'Practice':showReport?'Report':p
 const same=lastScreen===screen
 const focused=same&&!dialog.open?document.activeElement?.dataset?.c:''
 const regions=['.hand .cards','.actions','.troops','.foot .ability:nth-child(2)','.foot .ability:last-child','.roster','.responseList']
 const positions=same?regions.map(selector=>{
  const el=main.querySelector?.(selector)
  return el?[selector,el.scrollLeft,el.scrollTop]:null
 }).filter(Boolean):[]
 main.innerHTML=nav().replace('</header>',musicToggle+'</header>')+scoreLine()+(practice||p==='Draft'?lineup():['Opening','Camp'].includes(p)?opening():p==='Economy'?(v.Choosing?pickPanel()+msg:home()):battlefield())
 main.className=same?'':'screenIn'
 fitStage()
 lastScreen=screen
 for(const [selector,left,top] of positions){
  const el=main.querySelector?.(selector)
  if(el){el.scrollLeft=left;el.scrollTop=top}
 }
 restoreFocus(main,focused)
 if(lesson&&!lesson.free){
  const match=main.querySelector?.('.hand [data-c="'+currentStep().targets[0]+'"]')
  match?.scrollIntoView?.({block:'nearest',inline:'nearest'})
 }
 if(practice)return w.postMessage([{op:'practice',revision,ids:[...ids],hidden:[...hidden]}])
 if(p==='Draft'||regular()||mode==='visit')w.postMessage([{op:'preview',revision,part:groups().findIndex(p=>land.get(p.Keys[0]).group===group),ids:[...ids],hidden:[...hidden],target,color,parts:mode==='map'?groups():null}])
}
function modal(title,html){hideHint();if(!title.startsWith('操作重放'))replaying=false;dialog.className=''
 if(lesson&&!lesson.free&&v.phase==='Economy'){
  const cmd=title.startsWith('访问据点')?'site:2,-2':title.startsWith('建造一座')?'blueprint:'+v.optionIds[v.kinds.indexOf('建造')]:title==='法术与能力'&&v.Actions.length?'castPreview:0':''
  if(cmd)html='<style>dialog [data-c="'+cmd+'"]{outline:3px solid #efae28;outline-offset:-3px}</style>'+html
 }
 if(lesson&&!lesson.free&&lesson.seen.size&&!(title==='法术与能力'&&v.Actions.length)&&/^(繁荣 |个人功勋 |法术与能力|成就任务)/.test(title)){
  html=row(btn('看完了，继续教学','panelBack','gold'))+html
 }
 $('#detail').innerHTML='<h2 id=panelTitle tabindex="-1">'+esc(title)+'</h2>'+html
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
 dialog.querySelector?.('#panelTitle')?.focus?.({preventScroll:true})
}

function book(){
 const types=['生物','建筑图纸','经营法术','战斗法术','衍生法术','成就','宝物','战场','衍生生物']
 const list=deck.filter(code=>{
  const d=catalog[code]
  return (!cardType||d.type===cardType)&&(!exactTerm||d.keys?.includes(exactTerm))&&(code.startsWith(filter)||filter==='D'&&code.startsWith('X'))&&[code,d.name,d.type,d.text,d.meta,d.race,d.job,d.animal,d.window,d.note,d.rare,...(d.keys||[])].join(' ').toLowerCase().includes(query.toLowerCase())
 }).sort((a,b)=>types.indexOf(catalog[a].type)-types.indexOf(catalog[b].type)||a.localeCompare(b))
 matches=list
 const kinds=['',...types.filter(t=>deck.some(c=>catalog[c].type===t))].map(t=>btn(t||'全部类型','kind:'+t,t===cardType?'gold':'')).join('')
 const n=Math.max(1,Math.ceil(list.length/14))
 page=Math.min(page,n-1)
 const tabs=['','R','G','B','P','A','D'].map((a,i)=>btn(['全部','红色','绿色','蓝色','紫色','成就','衍生'][i],'filter:'+a,filter===a?'on':'')).join('')
 const leaves=list.slice(page*14,page*14+14).map(code=>'<div class=card><button class=pic title="'+esc(catalog[code].name)+'" data-c="face:'+code+'"><img loading=lazy src="'+asset('Faces/'+code+'.webp')+'" alt="'+esc(catalog[code].name)+'"></button><b>'+code+'</b></div>').join('')
 modal('王选卡册　·　共 '+deck.length+' 张','<div class=spread><div class=tools>'+tabs+'</div><div><input id=searchCard placeholder="牌名、编号或效果" value="'+esc(query)+'"> '+btn('搜索','search')+' '+btn('重置','resetSearch')+'</div></div><div class=tools>'+kinds+(exactTerm?btn('词条 · '+exactTerm+' ×','termOff','gold'):'')+'</div><div class=leaves>'+(leaves||'<p>没有匹配项，试试其他关键词。</p>')+'</div><div class=spread>' +panelBack()+'<button data-c="prev" '+(page===0?'disabled':'')+'>上一页</button><b>第 '+(page+1)+' / '+n+' 页　·　'+list.length+' 张</b>'+'<button data-c="next" '+(page+1>=n?'disabled':'')+'>下一页</button></div>')
 dialog.className='library'

}

function tile(k){
 const t=v.map.find(x=>x.Key===k),p=v.Plots.find(x=>x.Keys.includes(k))
 if(practice||!['Opening','Camp','Economy'].includes(v.phase)){
  focus=k
  return modal('领地总览',map(true)+'<div class=breakdown>'+esc(describeTile(k))+'</div>')
 }
 focus=k
 if(mode==='map'&&!p&&!t.Peak&&!t.Site&&!Object.hasOwn(v.Land,k)){
  if(!land.has(k)&&validTiles&&!validTiles.has(k)){$('#msg').textContent='此格当前不可选，请检查相邻地格、等级和金币。';return}
  if(land.has(k))land.delete(k)
  else land.set(k,{group,color})
  return render()
 }
 if(['Opening','Camp'].includes(v.phase)&&!dialog.open)return render()
 if(v.Pending&&!v.Choosing&&!v.kinds.includes('弃牌')&&t.Site&&!t.Site.Completed)return click('site:'+k)
 const matchesAt=v.targets.map((a,i)=>v.Pending&&v.kinds[i]==='建造'&&(!blueprint||v.optionIds[i]===blueprint)&&p?.Keys.includes(a)?i:-1).filter(i=>i>=0)
 if(matchesAt.length===1)return buildConfirm(matchesAt[0])
 const build=v.targets.map((a,i)=>v.Pending&&v.kinds[i]==='建造'&&(!blueprint||v.optionIds[i]===blueprint)&&p?.Keys.includes(a)?btn(v.labels[i]+v.terrain[i],'buildAt:'+i):'').join('')
 modal(t.Site?.Name||def(p?.Building).name||'地格 '+k,'<p>'+esc(t.Site?.Note||(t.Peak?'山湖不可开垦':p?'已占领 · '+p.Keys.join(' / '):'开垦费用 '+t.Price+' 金 · 需要已有 '+t.Need+' 格领地'))+'</p>'+(t.Site?'<p>'+(t.Site.Completed?'已完成':(t.raid?'清剿战力':'繁荣要求')+' '+t.Site.Threshold)+'</p>':'')+(def(p?.Building).code?cards([p.Building]):'')+row(build+(regular()&&!p&&!t.Site&&!t.Peak?btn('开垦此地','claim:'+k):'')))
}
let loading=null,logTab='public',logPage=0,logQuery='',replaying=false
function draftState(){
 return {seed:history[0]?.seed,phase:v.phase,keeps:v.phase==='Opening'?[...ids]:[],camp:v.phase==='Camp'?camp:-1}
}
function snapshot(){
 const me=v.seats[0]
 return {history,order:[...order],draft:draftState(),step:v.step,phase:v.phase,
  label:'第 '+v.Round+' 轮 · '+titles[v.phase]+' · '+new Date().toLocaleString('zh-CN',{hour12:false}),
  stats:'生命 '+me.Hp+'　金币 '+me.Gold+'　芯材 '+me.Wood+'　基础分 '+me.Score}
}
const slotKey=i=>i===0?key+'.previous':key+i
const slotName=i=>i?'存档 '+i:'切换前备份'
function validHistory(h){
 return Array.isArray(h)&&h.length>0&&h[0]?.op==='new'&&Number.isInteger(h[0].seed)&&h[0].seed>=0&&h[0].seed<=2147483647&&h.slice(1).every(c=>['auto','keep','hire','visit','land','send','pick','undo'].includes(c?.op)&&
 (c.op!=='pick'||Number.isInteger(c.index)&&c.index>=0))
}
function slotData(i){
 try{
  const raw=localStorage.getItem(slotKey(i))
  if(raw==null)return null
  const r=JSON.parse(raw)
  if(!validHistory(r?.history)||!Array.isArray(r.order)||!r.order.every(Number.isInteger))return {bad:true}
  if(r.step!=null&&(!Number.isInteger(r.step)||r.step<0))return {bad:true}
  if(r.draft&&(!Array.isArray(r.draft.keeps)||!Number.isInteger(r.draft.camp)))return {bad:true}
  return r
 }catch{return {bad:true}}
}
function slotSummary(r){
 if(!r)return '空位'
 if(r.bad)return '无法读取，请检查存档'
 const d=r.draft
 return '<b>'+esc(r.label)+'</b><div>牌序 '+r.history[0].seed+(r.step!=null?'　·　第 '+r.step+' 步':'')+'</div><small>'+esc(r.stats||'')+
 (d?.phase==='Opening'?'　已选 '+d.keeps.length+' / 4':d?.phase==='Camp'&&d.camp>=0?'　'+colors[d.camp]+'色驻地':'')+'</small>'
}
function slots(save,message=''){
 const rows=(save?[1,2,3]:[1,2,3,0]).map(i=>{
  const r=slotData(i)
  const action=save?btn(r?'覆盖':'保存','write:'+i,r?'':'gold'):r&&!r.bad?btn('读取','read:'+i,'gold'):''
  return '<article class=saveSlot><strong>'+slotName(i)+'</strong><div>'+slotSummary(r)+'</div>'+action+'</article>'
 }).join('')
 if(atTitle&&!save){
  const resume=canResume()?row(btn('继续游戏','enter','gold')):''
  return modal('读取存档',resume+rows+row(btn('返回主页','panelBack')))
 }
 modal(save?'保存当前进度':'读取网页存档',row(btn('保存','save',save?'gold':'')+btn('读取','load',save?'':'gold')+btn('返回对局','panelBack'))+
 '<div class=breakdown>'+(message?esc(message)+'<br>':'')+'当前　'+slotSummary(snapshot())+'</div>'+rows+'<p>仅存于本机当前浏览器。切换前备份保留最近一次读档或重开前的对局。</p>')
}
function fresh(){
 modal('重新开局','<div class=breakdown>当前　'+slotSummary(snapshot())+'</div><p>随机抽取 8 张起始牌和 2 张成就任务。重开前自动备份当前对局，三个手动存档保持不变。</p><div class=tools><label>牌序 <input id=seed type=number min=0 max=2147483647 value="'+randomSeed()+'"></label>'+btn('复现本局','sameSeed')+btn('随机牌序','randomSeed')+'</div><p id=seedError aria-live=polite></p>'+row(btn('取消','panelBack')+btn('确认重开','restart','gold')))
}
function switchGame(record){
 const prior=snapshot()
 try{localStorage.setItem(slotKey(0),JSON.stringify(prior))}
 catch{return modal('无法备份','存储空间不足或浏览器禁止写入，已保留当前对局。')}
 atTitle=false
 loading={record,prior}
 dialog.close();send(record.history,true)
}
function restoreFailed(){
 if(!loading)return false
 if(loading.auto){
  const raw=loading.auto
  loading=null;busy=false;startRecovery(raw)
  return true
 }
 const prior=loading.prior
 loading=null
 if(!prior)return false
 busy=false
 loading={record:prior,prior:null,recovering:true}
 send(prior.history,true)
 return true
}
function startRecovery(raw){
 try{localStorage.setItem(key+'.unreadable',raw)}
 catch{return fail('自动存档无法读取，存储空间不足，已保留原数据')}
 loading={record:{order:[]},recoveredAuto:true}
 send(start(0),true)
}
function restoreDraft(d){
 if(!d||d.seed!==history[0].seed||d.phase!==v.phase)return
 if(v.phase==='Opening'&&Array.isArray(d.keeps)&&d.keeps.length<=4)
  for(const k of d.keeps)if(v.Candidates.includes(k))ids.add(k)
 if(v.phase==='Camp'&&Number.isInteger(d.camp)&&d.camp>=0&&d.camp<4)camp=d.camp
}
function logs(){
 replaying=false;viewIndex=-1
 const tabs=[['public','公开操作'],['mine','本席记录'],['reveal','揭晓结果']]
 const entries=logTab==='mine'?v.Notes:logTab==='reveal'?v.Reveals.map(r=>r.Title+'　'+r.Result):v.log
 const list=entries.map((text,i)=>({text,i})).filter(x=>x.text.includes(logQuery))
 const pages=Math.max(1,Math.ceil(list.length/24))
 logPage=Math.max(0,Math.min(pages-1,logPage))
 const end=list.length-logPage*24
 const rows=list.slice(Math.max(0,end-24),end).map(x=>'<li value="'+(x.i+1)+'">'+esc(x.text)+'</li>').join('')
 modal('对局记录 · 牌序 '+history[0].seed,row(tabs.map(([id,t])=>btn(t,'logTab:'+id,id===logTab?'gold':'')).join(''))+
 '<div class="tools logSearch"><input id=logInput placeholder="搜索当前记录" value="'+esc(logQuery)+'">'+btn('搜索','logFind')+btn('清除','logClear')+'</div>'+
 (rows?'<ol class=journal>'+rows+'</ol>':'<p class=empty>暂无匹配记录</p>')+
 '<div class=spread><button data-c="older" '+(logPage+1>=pages?'disabled':'')+'>更早</button><b>'+list.length+' 条　·　'+(logPage+1)+' / '+pages+'</b><button data-c="newer" '+(!logPage?'disabled':'')+'>更新</button></div>'+
 row(btn('从开局重放','replay:0','gold')+btn('操作重放 · 当前步','replay:'+v.step)+btn('返回对局','panelBack')))
}
const clear=()=>{blueprint=0;ids.clear();hidden.clear();land.clear();target='';group=0}
const choose=(kind)=>v.kinds.map((a,i)=>a===kind?btn(v.labels[i],'pick:'+i):'').join('')
function click(command){
 if(!command||busy||!v)return;hideHint()
 if(command!=='undo'&&$('#notice').textContent==='已撤回上一条指令。')$('#notice').textContent=''
 const [op,arg]=command.split(':'),i=Number(arg)
 if(atTitle&&op==='tutorial')return intro()
 if(atTitle&&op==='beginLesson')return beginLesson()
 if(lesson&&handleLesson(command,op,i))return
 if(op==='enter'){if(dialog.open)dialog.close();atTitle=false;render();return}
 if(op==='newRandom'){if(dialog.open)dialog.close();atTitle=false;return send(start(randomSeed()),true)}
 if(op==='title'){atTitle=true;revision++;$('#gains').innerHTML='';titleScreen();return}
 if(op==='ranking')return modal('四席排名',scoreboard())
 if(!dialog.open)panels=[]
 if(['face','view','linked','glossary','art','keyword','pileCard','castPreview','spells','abilityOptions'].includes(op))rememberPanel()
 if(['panelBack','backCard','returnArt'].includes(op))return goBack()
 if(op==='browse'){if(matches[i])return view(matches[i],{});return}
 if(op==='kind'){cardType=arg;page=0;return book()}
 if(op==='termOff'){exactTerm='';page=0;return book()}
 if(op==='termSearch'||op==='termClear'){termQuery=op==='termClear'?'':$('#termInput').value.trim();return glossary()}
 if(op==='spellTab')return spellBook(arg)
 if(op==='compareHand')return modal('当前手牌 · '+order.length+' 张',cards([...order])+row(btn('返回选择','panelBack')))
 if(op==='decide')return decide(i)
 if(op==='abilityOptions')return abilityOptions(i)
 if(op==='castPreview')return castPreview(i)
 if(op==='groupPage'){
  if(Object.hasOwn(panelPages,arg)){panelPages[arg]=Number(command.split(':')[2]);render()}
  return
 }
 if(op==='jump'){
  if(['map','actions','hand','ability'].includes(arg)){
   const region=main.querySelector?.('.'+arg)
   if(region){region.tabIndex=-1;region.focus?.({preventScroll:true});region.animate?.([{outline:'4px solid #f4c769'},{outline:'4px solid transparent'}],{duration:550})}
  }
  return
 }
 if(op==='camp'&&v.phase==='Camp'){camp=i;focus='0,0';return render()}
 if(op==='settle'){if(v.phase==='Camp'&&camp>=0)return send({op:'pick',index:camp});return}
 if(op==='pileCard'){
  const [,code]=command.split(':')
  matches=[]
  return view(code,{},0)
 }
 if(op==='sites'){
  const sites=v.map.filter(t=>t.Site)
  return modal('地图据点 · '+sites.length,'<div class=siteList>'+sites.map(t=>'<button data-c="locate:'+t.Key+'"><span class=spread><b>'+esc(t.Site.Name)+'</b>'+t.Key+'　'+(t.Site.Completed?'已完成':(t.raid?'战力 ':'繁荣 ')+t.Site.Threshold)+'</span><small>'+esc(t.Site.Note)+'</small></button>').join('')+'</div>')
 }
 if(op==='locate'){
  focus=arg;dialog.close()
  if(practice||!['Opening','Camp','Economy'].includes(v.phase))return modal('领地总览',map(true)+'<p>'+esc(describeTile(arg))+'</p>')
  render()
  const tile=main.querySelector?.('[data-c="tile:'+arg+'"]')
  tile?.focus()
  return
 }
 if(op==='handScroll'){
  const strip=$('.hand .cards')
  strip?.scrollBy?.({left:i*strip.clientWidth*.75,behavior:'smooth'})
  return
 }
 if(op==='fresh')return fresh()
 if(op==='sameSeed'||op==='randomSeed'){$('#seed').value=op==='sameSeed'?history[0].seed:randomSeed(Number($("#seed").value));return}
 if(op==='restart'){
  const raw=String($('#seed').value).trim(),seed=Number(raw)
  if(!raw||!Number.isInteger(seed)||seed<0||seed>2147483647){$('#seedError').textContent='请填写 0 至 2147483647 之间的整数。';return}
  return switchGame({history:start(seed),order:[]})
 }
 if(op==='save'||op==='load')return slots(op==='save')
 if(op==='write'||op==='overwrite'){
  if(![1,2,3].includes(i))return
  const old=slotData(i)
  if(old&&op==='write')return modal('覆盖'+slotName(i)+'？','<p>原存档</p>'+slotSummary(old)+'<div class=breakdown>将替换为　'+slotSummary(snapshot())+'</div>'+row(btn('取消','save')+btn('确认覆盖','overwrite:'+i,'discardBtn')))
  try{localStorage.setItem(slotKey(i),JSON.stringify(snapshot()));return slots(true,'已保存到'+slotName(i))}
  catch{return modal('保存失败','请检查浏览器存储权限或剩余空间。')}
 }
 if(op==='read'||op==='restore'){
  const r=slotData(i)
  if(!r||r.bad)return slots(false,'该位置无法读取，当前对局未变。')
  if(op==='restore')return switchGame(r)
  return modal('读取'+slotName(i)+'？','<div class=breakdown>'+slotSummary(r)+'</div><p>将备份当前对局并替换自动进度。</p>'+row(btn('取消','load')+btn('确认读取','restore:'+i,'gold')))
 }
 if(op==='rules'||op==='guide')return modal('地图与行动','<div class=rules><h3>'+goal+'</h3>基础分 = 繁荣 × 1 + 功勋 × 3。<h3>选择起手牌</h3>八选四后选择驻地，优先让驻地颜色与生物相符。<h3>经营</h3>每轮四次行动。指令从左到右为Ⅰ、Ⅱ、Ⅲ级，强度影响效果。开垦上限依次为 1、2、3 格，Ⅲ级还可分块。探索补牌，开垦增加同色容量，招募组建队伍。使用指令后它会移至Ⅰ级。休息得到 3 金，不能附加建造或访问。<h3>领地</h3>选择开垦，再点地图空格。清剿后，原格需另付金币开垦。三级可分成多块。建造需要整块同色空地和芯材。非休息行动后，有可用项目时选择一项附加行动。建造、访问或研习不再扣行动。点据点可自行选兵清剿。最后一次行动后，结束经营前仍可发动符合条件的能力。<h3>战场</h3>点击卡牌下方的留守、主战或潜伏分配任务。揭晓后选择响应或跳过，战报结算后进入下一轮。繁荣加三倍功勋达到 100 分或第九轮结束时，存活队伍计入成就分，同分比较生命。<h3>操作</h3>右键或放大按钮查看卡牌，拖动手牌排序。经营时按 Alt + 1 至 4 跳到地图、行动、手牌和能力区。Esc 返回上层或退出试排。撤回只对规则允许的指令生效。</div>')
 if(['income','merit','tasks'].includes(op))return progressPanel(op)
 if(op==='arena')return previewBattle()
 if(op==='leavePractice')return leavePractice()
 if(op==='react'){actorChoice=i;return render()}
 if(op==='send'&&(practice||v.phase!=='Draft'||approvedPlan!==revision))return
 if((practice||v.phase==='Draft')&&['job','expandArmy','all','clear','invert'].includes(op)){
  const roster=$('.roster'),scroll=roster?.scrollTop||0
  if(op==='expandArmy'){panelPages.army=wideArmy?panelPages.army*2:Math.floor(panelPages.army/2);wideArmy=!wideArmy}
  else if(op==='job'){
   const job=Number(command.split(':')[2])
   if(!v.Ready.includes(i)||![0,1,2].includes(job)||(job===2&&!def(i).hidden))return
   if(job)ids.add(i);else ids.delete(i)
   if(job===2)hidden.add(i);else hidden.delete(i)
  }else{
   const previous=new Set(ids)
   hidden.clear();ids.clear()
   for(const k of v.Ready)if(op==='all'||(op==='invert'&&!previous.has(k)))ids.add(k)
  }
  render()
  const freshRoster=$('.roster')
  if(freshRoster)freshRoster.scrollTop=scroll
  return
 }

 if(op==='seat'){const s=v.seats[i];return modal(names[i]+' · 部队','金币 '+s.Gold+' · 芯材 '+s.Wood+' · 繁荣 '+s.Prosperity+' · 手牌 '+s.HandCount+' · 法术 '+s.SpellCount+cards(s.Army)+'休整中　'+s.Tired.map(name).join('、'))}
 if(op==='mapView')return modal('领地总览',map(true))
 if(op==='replay'){replaying=true;viewIndex=Math.max(0,Math.min(v.step,i));return w.postMessage([{op:'replay',index:viewIndex}])}
 if(op==='logs'){if(!replaying){logTab='public';logQuery='';logPage=0}return logs()}
 if(op==='logTab'){logTab=arg;logQuery='';logPage=0;return logs()}
 if(op==='logFind'||op==='logClear'){logQuery=op==='logFind'?$('#logInput').value.trim():'';logPage=0;return logs()}
 if(op==='older'||op==='newer'){logPage+=op==='older'?1:-1;return logs()}
 if(op==='pile')return modal('普通牌库 · '+v.DeckCount,'剩余牌序不公开。'+cards(v.Display))
 if(op==='discard')return publicPile(i||0,Number(command.split(':')[2])||0)
 if(op==='spells')return spellBook()
 if(op==='direct')return modal('调令',row(choose('调令')))
 if(op==='explore')return explorePanel()
 if(op==='inspect'){if(practice||v.phase==='Draft')return click('seat:'+i);inspected=i;finalPage=0;return render()}
 if(op==='squad'){
  const team=v.Results.find(t=>t.Main.Seat===inspected)?.Sent||[]
  return modal(names[inspected]+' · 公开参战成员',cards(team))
 }
 if(op==='finalPage'){finalPage=i;return render()}
 if(op==='lastReport'){showReport=!showReport;return render()}
 if(op==='search'){query=$('#searchCard').value.trim();page=0;return book()}
 if(op==='resetSearch'){filter=query=cardType=exactTerm='';page=0;return book()}
 if(op==='book')return book()
 if(op==='glossary'){termQuery='';return glossary()}
 if(op==='keyword'){filter=query=cardType='';exactTerm=arg;page=0;return book()}
 if(['land','hire','visit'].includes(op)&&(validOrder!==revision||op!==(mode==='map'?'land':mode)))return
 if(op==='visitList')return visitList()
 if(op==='buildList')return buildList()
 if(op==='buildAt')return buildConfirm(i)
 if(op==='clearPart'){for(const [k,t] of land)if(t.group===group)land.delete(k);return render()}
 if(op==='huntAll'||op==='huntNone'){ids.clear();if(op==='huntAll')v.Ready.forEach(k=>ids.add(k));return render()}
 if(op==='blueprint'){if(dialog.open)dialog.close();clear();blueprint=i;mode='build';return render()}
 if(op==='face'||op==='view'||op==='linked'){
  if(op!=='face')matches=[]
  const code=op==='view'?def(i).code:arg,id=op==='view'?i:0

  return view(code,def(id),id)
 }
 if(op==='art')return modal('高清原画','<img class=large src="'+asset('Art/'+arg+'.webp')+'">'+btn('返回卡面','returnArt:'+arg))
 if(op==='filter'){filter=arg;page=0;return book()}
 if(op==='prev'||op==='next'){page=Math.max(0,page+(op==='prev'?-1:1));return book()}
 
 if(op==='tile')return tile(arg)
 if(op==='undo'&&!v.undo)return modal('暂时不能撤回','仅可撤回尚未公开、规则允许的开垦或招募。抓牌、揭晓信息或其他席行动后无法撤回。')
 if(op==='zones'&&dialog.open){zones=!zones;return modal('领地总览',map(true))}
 if(dialog.open)dialog.close()
 if(op==='select'||op==='hide'){
  const set=op==='hide'?hidden:ids
  if(set.has(i)){set.delete(i);if(set===ids)hidden.delete(i)}
  else if(v.phase==='Opening'&&ids.size>=4){$('#msg').textContent='已选择四张，请先取消一张';return}
  else {if(!practice&&regular()&&v.RecruitRank<3)ids.clear();set.add(i)}
  if(!practice&&regular()){land.clear();focus='';mode='hire'}
 }else if(op==='zones')zones=!zones
 else if(op==='sort'){order.sort((a,b)=>def(a).hue-def(b).hue||def(a).level-def(b).level||a-b);remember()}
 else if(op==='cancel'||op==='clear'){clear();mode=''}
 else if(op==='hireTab'||op==='landTab'||op==='claim'){clear();partColors.fill(color);mode=op==='hireTab'?'hire':'map';if(op==='claim')return tile(arg)}
 else if(op==='site'){clear();target=focus=arg;mode='visit'}
 else if(op==='color'){partColors[group]=color=i;for(const t of land.values())if(t.group===group)t.color=i}
 else if(op==='group'){group=i;color=partColors[i]}
 else if(op==='land')return send({op,parts:groups()})
 else if(op==='pick')return send({op,index:i})
 else return send({op,ids:[...ids],hidden:[...hidden],target,color})
 render()
}
$('#close').onclick=()=>{replaying=false;dialog.close()}
document.addEventListener('contextmenu',e=>{const el=e.target.closest('[data-id]');if(el){e.preventDefault();click('view:'+el.dataset.id)}})
dialog.oncancel=e=>{if(replaying){e.preventDefault();logs();return}if(panels.length){e.preventDefault();goBack()}}
document.addEventListener('keydown',e=>{
 if(e.isComposing||atTitle&&!dialog.open)return
 if(!dialog.open&&!busy&&v?.phase==='Economy'&&!practice&&!v.Choosing&&e.altKey&&!e.ctrlKey&&!e.metaKey&&['1','2','3','4'].includes(e.key)){
  e.preventDefault();return click('jump:'+['map','actions','hand','ability'][Number(e.key)-1])
 }
 if(dialog.open&&e.key==='Enter'&&e.target?.id==='logInput'){e.preventDefault();return click('logFind')}
 if(dialog.open&&replaying&&e.target?.id!=='scrub'&&['Home','End','ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();return click('replay:'+({Home:0,End:v.step,ArrowLeft:viewIndex-1,ArrowRight:viewIndex+1}[e.key]))
 }
 if(!dialog.open&&!practice&&!busy&&v&&(e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key?.toLowerCase()==='z'&&!e.target?.matches?.('input,textarea')){
  e.preventDefault();if(!e.repeat)click('undo');return
 }
 if(dialog.open&&!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&['ArrowLeft','ArrowRight'].includes(e.key)&&!e.target?.matches?.('input,textarea,select')){
  const dir=e.key==='ArrowLeft'?-1:1
  if(dialog.className==='library'){e.preventDefault();return click(dir<0?'prev':'next')}
  if(dialog.className==='focusCard'&&matches.includes(activeCode)){
   const to=matches.indexOf(activeCode)+dir
   e.preventDefault();if(matches[to])click('browse:'+to)
   return
  }
 }
 if(dialog.open&&e.key==='Enter'&&!e.isComposing&&['searchCard','termInput'].includes(e.target?.id)){
  e.preventDefault();return click(e.target.id==='searchCard'?'search':'termSearch')
 }
 if(e.key==='Escape'&&!dialog.open&&!busy&&practice)return leavePractice()
 if(lesson&&!dialog.open&&e.key==='Escape'&&!busy&&!lesson.free)return click('exitLesson')
 if(e.key==='Escape'&&!dialog.open&&!busy&&v?.phase==='Camp'){camp=-1;return render()}
 if(e.key==='Escape'&&!dialog.open&&!busy&&showReport){click('lastReport');return}
 if(e.key==='Escape'&&!dialog.open&&!busy&&v?.phase==='Response'&&actorChoice>=0){click('react:-1');return}
 if(e.key==='Escape'&&!dialog.open&&!practice&&v?.phase==='Economy'&&mode&&!busy){
  e.preventDefault();click('cancel');return
 }
 if(['Enter',' '].includes(e.key)&&e.target.matches('.tile')){e.preventDefault();click(e.target.dataset.c)}})
document.addEventListener('wheel',e=>{
 const strip=e.target.closest('.hand .cards')
 if(!strip||e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return
 const max=strip.scrollWidth-strip.clientWidth
 if(max<=0||e.deltaY<0&&strip.scrollLeft<=0||e.deltaY>0&&strip.scrollLeft>=max-1)return
 e.preventDefault();strip.scrollLeft+=e.deltaY*(e.deltaMode===1?24:e.deltaMode===2?strip.clientWidth:1)
},{passive:false})
document.addEventListener('dragstart',e=>{hideHint();const t=e.target.closest('[draggable=true]');if(t){drag=Number(t.dataset.id);e.dataTransfer.setData('text/plain',String(drag))}})
document.addEventListener('dragover',e=>{
 if(drag===null)return
 e.preventDefault()
 const mark=e.target.closest('[draggable=true]')
 if(mark!==dragMark){dragMark?.classList.remove('insert','afterCard');dragMark=mark;if(mark&&Number(mark.dataset.id)!==drag){mark.classList.add('insert');mark.classList.toggle('afterCard',order.indexOf(Number(mark.dataset.id))>order.indexOf(drag))}}
})
document.addEventListener('pointerover',e=>{
 const t=e.target.closest('[data-id]')
 if(!t||e.pointerType!=='mouse'||t.contains(e.relatedTarget)||dialog.open)return
 hideHint();quickTimer=setTimeout(()=>showHint(t),300)
})
document.addEventListener('pointerout',e=>{
 const t=e.target.closest('[data-id]');if(t&&!t.contains(e.relatedTarget))hideHint()
})
document.addEventListener('scroll',hideHint,true)
document.addEventListener('pointerdown',hideHint)
dialog.addEventListener?.('click',e=>{
 if(e.target!==dialog)return
 const r=dialog.getBoundingClientRect()
 if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)return
 if(replaying)return logs()
 goBack()
})
document.addEventListener('dragend',()=>{dragMark?.classList.remove('insert','afterCard');dragMark=null;drag=null})
document.addEventListener('drop',e=>{
 const t=e.target.closest('[draggable=true]');if(!t||!order.includes(drag))return
 e.preventDefault();const at=order.indexOf(Number(t.dataset.id));order.splice(order.indexOf(drag),1);order.splice(at,0,drag);drag=null;remember();render()
})
document.addEventListener('click',e=>click(e.target.closest('[data-c]')?.dataset.c))
titleScreen()
if(!assetsReady){
 preload((count,total)=>globalThis.assetProgress?.(count,total))
 .then(async()=>{
  await import('./music.js?v=29')
  assetsReady=true
  if(atTitle&&v)titleScreen()
 }).catch(e=>globalThis.bootError(e.message))
}
try{
 deck=await (await fetch('cards.json',{signal:AbortSignal.timeout(15000)})).json()
 let saved,raw
 try{raw=localStorage.getItem(key);saved=JSON.parse(raw)}catch{}
 if(validHistory(saved)){
  let draft
  try{draft=JSON.parse(localStorage.getItem(key+'.draft'))}catch{}
  try{const prior=JSON.parse(localStorage.getItem(key+'.order'));if(Array.isArray(prior))order=prior.filter(Number.isInteger)}catch{}
  loading={record:{history:saved,order,draft},auto:raw}
  send(saved,true)
 }else if(raw)startRecovery(raw)
 else send(start(0),true)
}catch(e){fail(e.message)}

function replayFrame(f){
 const cols=['席位','生命','金','芯材','繁荣','功勋','地格','手牌','弃牌','部队','休整','指令']
 const lines=f.seats.map(s=>'<tr class="'+(s.Id===f.Actor?'acting':'')+'">'+[names[s.Id],s.Hp,s.Gold,s.Wood,s.Prosperity,s.Merit,s.land,s.HandCount,s.discard,s.army,s.tired,s.Orders.join(' › ')].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')
 const step=(label,n,cls='')=>'<button class="'+cls+'" data-c="replay:'+n+'" '+(n<0||n>v.step||n===f.replay?'disabled':'')+'>'+label+'</button>'
 const pick=f.candidates.length>0
 const summary=f.phase==='Draft'?'秘密派遣 · 已锁定 '+f.locked+' / '+f.seats.filter(s=>s.Hp>0).length+' 席':f.End||f.log.at(-1)||'本局开始'
 const mine='<div class=frameCards><p><b>'+(pick?'我的候选牌':'我的手牌')+'</b>　'+esc((pick?f.candidates:f.hand).join('、')||'无')+'</p><p><b>探索候选牌</b>　'+esc(f.display.join('、')||'无')+'</p><p>牌库 '+f.DeckCount+' 张　·　法术 '+f.spells+' 张　·　'+(f.camp<0?'待选驻地':colors[f.camp]+'色驻地')+'</p></div>'
 modal('操作重放 · 第 '+f.Round+' 轮 · '+titles[f.phase],
 '<div class=spread><b>牌序 '+history[0].seed+'　·　第 '+f.replay+' / '+v.step+' 步　'+(names[f.Actor]||'')+'</b>'+btn('返回本局记录','logs')+'</div>'+
 '<div class=breakdown>'+esc(summary)+'</div><input type=range aria-label="重放进度" id=scrub style="width:100%" min=0 max="'+v.step+'" value="'+f.replay+'"><div style="overflow:auto"><table><thead><tr><th>'+cols.join('<th>')+'</thead><tbody>'+lines+'</tbody></table></div>'+
 mine+'<p>只读回放 · 金色行表示行动席。左右键逐步查看，Esc 返回记录。</p>'+
 row(step('开局',0)+step('上一步',f.replay-1)+step('下一步',f.replay+1,'gold')+step('跳到最后',v.step)))
 dialog.className='replayPanel'
 $('#scrub').onchange=e=>click('replay:'+e.target.value)
}

function describeTile(k){
 const t=v.map.find(x=>x.Key===k),p=v.Plots.find(x=>x.Keys.includes(k))
 if(!t)return ''
 if(t.Type==='驻')return '中央传送驻地 · 免费提供 1 点同色容量，不可建造'
 if(t.Site)return t.Site.Name+' · '+(t.Site.Completed?'已完成':(t.raid?'清剿战力 ':'繁荣要求 ')+t.Site.Threshold)+'　'+t.Site.Note
 if(t.Peak)return t.Type+' · 不可开垦'
 if(p){
  const opts=planFor(blueprint).filter(j=>p.Keys.includes(v.targets[j]))
  if(blueprint&&opts.length)return name(blueprint)+' · '+def(blueprint).level+' 芯材'+v.terrain[opts[0]]
  return (p.Building>=1000?name(p.Building):p.Number<=1?'传送驻地':'空地')+' · '+p.Keys.length+' 格 · '+(colors[p.Color]||'无')+'色'
 }
 return '地格 '+k+'　开垦 '+t.Price+' 金'+(t.Need?' · 需已有 '+t.Need+' 格领地':'')+(mode==='map'&&validTiles?.has(k)?' · 可选择':'')
}
function mapHover(e,on){
 const tile=e.target.closest('.tile')
 if(!tile||tile.contains(e.relatedTarget))return
 const box=tile.closest('.map')?.querySelector('.mapInfo')
 if(!box)return
 box.hidden=!on
 if(on)box.textContent=describeTile(tile.dataset.c.slice(5))
}
for(const evt of ['pointerover','focusin','pointerout','focusout'])document.addEventListener(evt,e=>mapHover(e,evt==='pointerover'||evt==='focusin'))

