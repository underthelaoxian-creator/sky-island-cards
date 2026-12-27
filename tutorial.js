export const goal='目标 100 分 · 每点繁荣 1 分，每点功勋 3 分'
export function orderInfo(v,kind){
 const level=v.Orders.indexOf(kind)+1
 const rank=v.RecruitRank
 const effect=kind==='探索'?['抓 1 张','抓牌或发现','抓 1 再发现'][level-1]:kind==='开垦'?['至多 1 格','至多 2 格','3 格可分块'][level-1]:rank===1?'1 名 ≤ Ⅱ级':rank===2?'任意 1 名':'总等级 ≤ '+rank
 return {level,label:['Ⅰ','Ⅱ','Ⅲ'][level-1],effect}
}
/** Fixed seed 2. Targets are live board commands, never engine mutations. */
export const chapters=['留牌','驻地','施法与开垦','招募与建造','探索','收尾','派遣','响应','战报','毕业']
export function lessonStep(v,{ids,camp,mode,land,switched,seen}){
 const step=(n,text,...targets)=>({n,text,targets})
 const pick=k=>'pick:'+v.kinds.indexOf(k)
 if(v.Round>1)return step(10,'你的队伍已进入第二轮。完成结业挑战，随后可以继续这场对局。','quiz')
 if(v.phase==='Effect'&&v.Left===4)return step(3,'点余辉剑士并确认置底，换取 2 繁荣。留下烽火哨塔，招募后就能建造。','decide:0')
 switch(v.phase){
 case 'Opening':{
  const left=v.Candidates.slice(0,4).filter(id=>!ids.has(id))
  return left.length?step(1,'先凑齐 100 分。点亮上排四张生物，保留长途护粮兵。已选 '+ids.size+' / 4。',...left.map(i=>'select:'+i)):
   step(1,'确认保留四张。没选的牌会公开弃置，对手也能看到。','keep')
 }
 case 'Camp':return camp===0?step(2,'确认红色驻地。中央驻地免费提供一点红色容量，但不能放建筑。','settle'):step(2,'点红色驻地，为护粮兵提供容量，同时获得 1 点红色共鸣力，用来施法。','camp:0')
 case 'Economy':
  if(!v.Left)return step(6,'行动用完了。结束经营，接下来四席会同时决定派遣。',pick('结束经营'))
  if(v.Left===4){
   if(!seen.has('income'))return step(3,'点上方繁荣轨道，查看每轮收入。当前每轮 '+v.income+' 金，看看下一档需要多少繁荣。','income')
   if(!seen.has('merit'))return step(3,'再点下方功勋轨道，找到第一个奖励。功勋既能解锁奖励，又能提高基础分。','merit')
   const torch=v.Actions.find(a=>a.Tag==='RE1')
   if(torch)return step(3,'探路火把需要同色共鸣达标。'+v.spellInfo[torch.Source].gate+'（已有 / 需要）。点施放法术并确认，共鸣不会扣除。','spells')
   const landOrder=orderInfo(v,'开垦')
   if(mode!=='map')return step(3,'指令强度不同，效果也不同。点'+landOrder.label+'级开垦（'+landOrder.effect+'），用后回到Ⅰ级，其他指令顺序调整。','landTab')
   return land.size?step(3,'核对金币预览，只开这一格。确认开垦后，观察指令顺序的变化。','land'):
    step(3,'点芯材堆旁的金色地格。保持红色，稍后用它建造哨塔。','tile:1,-1')
  }
  if(v.Left===3&&v.Pending)return mode==='visit'?step(3,'点确认访问，获得芯材。访问不扣行动，建造留到下次附加机会。','visit'):step(3,'开垦后可以附加一项动作。点访问据点，再选刚刚接壤的芯材堆。','visitList')
  if(v.Left===2&&v.Pending){
   const j=v.kinds.indexOf('建造')
   return mode==='build'?step(4,'点红色空地，核对芯材和繁荣，再确认建造。','buildAt:'+j,'tile:'+v.targets[j]):step(4,'招募后又有一次附加机会。点建造一座，选择烽火哨塔的地块。','buildList')
  }
  if(v.Left===2&&!seen.has('tower'))return step(4,'打开建筑列表，查看烽火哨塔的建成效果。还剩两次行动。','spellTab:build')
  if(v.Left===3){
   if(mode!=='hire')return step(4,'现在是'+orderInfo(v,'招募').label+'级招募（'+orderInfo(v,'招募').effect+'）。点招募，把手牌中的生物变成部队。','hireTab')
   return ids.size?step(4,'查看费用与剩余金币，再确认招募。随后使用第二次附加机会建造。','hire'):
    step(4,'在下方手牌点长途护粮兵。招募时要同时检查等级、颜色容量和金币。','select:'+v.hand.find(id=>v.defs[id].name==='长途护粮兵'))
  }
  if(v.Left===2)return step(5,'点'+orderInfo(v,'探索').label+'级探索（'+orderInfo(v,'探索').effect+'）。Ⅰ级只抓牌，Ⅱ级可选抓牌或发现，Ⅲ级两者都有。','explore')
  return step(6,'最后一次行动选休息，得到 3 金。休息不能附加建造或访问。',pick('休息'))
 case 'Effect':case 'Overflow':{
  const options=v.kinds.map((_,i)=>'decide:'+i)
  return v.Left?step(5,'比较展示的牌，任选一张并确认。手牌上限八张，超出时要弃牌。',...options):
   step(9,'阅读结算选项，任选一项并确认。成就的当前得分可能随局势改变。',...options)
 }
 case 'Draft':{
  const id=v.Ready[0]
  if(!switched)return step(7,'先试点护粮兵下方的留守。观察右侧预估战力，锁定前都能改派。','job:'+id+':0')
  return ids.has(id)?step(7,'检查战力后锁定并揭晓。只有具备潜伏能力的生物才能选潜伏。','send'):
   step(7,'留守不会贡献主战战力。现在把护粮兵改为主战，对照战力变化。','job:'+id+':1')
 }
 case 'Response':
  if(!seen.has('spells'))return step(8,'点法术书，检查手中法术的发动条件。不是每张法术都能在主战时发动。','spells')
  return step(8,'先看预计名次与生命。响应能改变结果，本次选跳过。若再次轮到你，继续跳过。',pick('跳过'))
 case 'Report':{
  if(!seen.has('inspect'))return step(9,'点击战报中的我方，查看战力、名次、奖励与承受的伤害。','inspect:0')
  const r=v.Results.find(t=>t.Main.Seat===0)
  return step(9,'本轮我方战力 '+r.Main.Power+'，生命 '+r.Before+' → '+r.After+'，休整 '+r.Tired.length+' 名。核对右侧明细后进入下一轮。',pick('换轮'))
 }
 default:return step(10,'查看结业挑战。','quiz')
 }
}
export const questions=[
 [0,'想在空地上建造，应该检查什么？',['整块空地的颜色、大小和芯材','只要相邻就能建造'],'图纸有地块要求。附加行动出现时，选建造并核对同色空地与芯材。'],
 [1,'准备清剿据点时，怎样避免派兵不足？',['只看手牌数量','在访问预览对照队伍战力与需求'],'点地图据点查看条件和奖励，选择就绪生物。清剿后的地格还要另付金币开垦。'],
 [0,'看到法术却无法发动，先看哪里？',['法术书中的时机、条件与费用','不断点击结束经营'],'法术书会列出可用能力和受限原因。主战响应要在自己的响应时机发动。'],
 [1,'怎样读懂两条奖励轨道？',['繁荣和功勋都只增加金币','繁荣决定收入，功勋解锁节点奖励'],'看轨道上的金币和调令、发现等奖励。功勋每点还计入三点基础分。'],
 [0,'什么时候会触发终局？',['基础分达到 100 或第九轮结束等条件','第一次拿到主战第一名'],'基础分看繁荣加三倍功勋。终局要看存活、成就加分与总分，同分再比生命。']
]

export const advanced=[
 ['建造建筑','探索时留一张图纸。查看它要求的颜色与格数，开垦相同颜色的整块空地。出现附加行动后，点图纸、选地，核对芯材再确认建造。'],
 ['访问据点','打开地图上的据点详情，选择不需要战斗的地点。出现访问机会时，核对条件和收益后确认访问。'],
 ['清剿据点','选择需要清剿的据点，点就绪生物组队。预览战力达标后再确认，记得为主战留下队伍。'],
 ['发动能力','点法术书中的可用能力或建筑列表，选择已满足时机和条件的能力，检查目标后确认。主战响应也可以完成此项。']
]
export function practiceGoal(v,cmd){
 if(cmd.op==='visit')return v.map.find(t=>t.Key===cmd.target)?.raid?2:1
 if(cmd.op!=='pick')return
 if(v.kinds[cmd.index]==='建造')return 0
 if(cmd.index>=v.labels.length-v.Actions.length&&cmd.index<v.labels.length)return 3
}

