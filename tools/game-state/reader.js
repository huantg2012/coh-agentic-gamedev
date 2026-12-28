// Runs from file://. The payload is passive JSON. No network or game saves.
const $ = s => document.querySelector(s);
const data = JSON.parse($('#data').textContent);
const {id,title,journey,images,rules,related,example,sample,delta} = data;
const esc = s => String(s ?? '—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const join = (items,fn) => items.map(fn).join('');
const pad = n => String(n+1).padStart(2,'0');
const kicker = s => `<div class="kicker">${esc(s)}</div>`;
const a = (href,label) => `<a href="${esc(href)}">${esc(label)}</a>`;
const source = (path,label) => a('../../../'+path.split('#')[0],label||path);
const details = (label,body,open=false) => `<details ${open?'open':''}><summary>${esc(label)}</summary>${body}</details>`;
const table = (head,rows) => `<div class="overflow"><table><thead><tr>${join(head,h=>`<th>${esc(h)}</th>`)}</tr></thead><tbody>${join(rows,r=>`<tr>${join(r,v=>`<td>${esc(v)}</td>`)}</tr>`)}</tbody></table></div>`;
const prose = body => join(body.split('\n\n'),p=>{
  const lines=p.trim().split('\n');
  const cells=l=>l.split('|').slice(1,-1).map(c=>c.trim());
  return lines[0].startsWith('|')?table(cells(lines[0]),lines.slice(2).map(cells)):`<p>${esc(p).replaceAll('\n','<br>')}</p>`;
});
const excerpts = items=>join(items,x=>details(x.title,`<article>${prose(x.body)}</article>`));
const ev = data.evidence.at(-1);
const stamp = e=>`${esc(e.id)} · ${esc(e.date)} · ${esc(e.revision.slice(0,9))}`;
const freshness = e=>({changed:'关联实现已有变动，请复核实测范围',unknown:'无法核对实测版本',unchanged:'所查实现与记录一致'})[e.freshness];
const pages = {choice:'玩法抉择',journey:'玩家旅程',rules:'规则与关联',...(data.sim?{sim:'试算'}:{}),proof:'实测',diff:'迭代'};
const cover=Object.keys(images).find(p=>p.endsWith('/contact-field.png'))||Object.keys(images)[0];
const captions={'contact-field':'新档初入晶化林床，尚未同化','healing-target-live':'定向疗愈的代价与得失','healing-details':'展开详情后仍可核对消耗','healing-broad':'广谱疗愈的冲击预告','healing-result':'调整后的身体','healing-tie':'最高并列的预览','healing-drawn':'随机去向已确定','healing-deepen-live':'深化会消耗归返机会','warning':'异源风险确认','gate':'出发口的去向选择'};
const caption = p => captions[p.split('/').at(-1).split('.')[0]]||p.split('/').at(-1);
const image = p=>`<img src="${images[p].url}" alt="${esc(caption(p))}">`;
let choice=0, grade='severe';
function home(){
  return `<div class="hero">${cover?image(cover)+`<button data-zoom="${esc(cover)}">实测画面　⤢</button>`:''}
    <div class="intro">${kicker(id+'   /   玩法手册')}<h1>${esc(title)}</h1><p>${esc(data.purpose)}</p></div></div>
    ${example?`<section class="block">
    <div class="row"><h2>下一趟去余烬脊，你要留下多少同化？</h2>${a('#sim','换个身体试算 →')}</div>
    <p class="note">${esc(example.condition)}</p>
    <div class="box decision"><div><div class="options">${join(example.rows,(r,i)=>`<button data-choice="${i}">${esc(r.label)}</button>`)}</div>
    <div class="note">本次消耗</div><div aria-live="polite" class="price"></div></div><div class="outcome" aria-live="polite"></div></div>
    ${details('对照所有选择',table(['选择','主源点数','回到林床','去余烬脊的移速','巡兵一击','两击后生命','消耗'],
      example.rows.map(r=>[r.label,r.points,r.home,r.speed.toFixed(1)+'%',r.hit,r.twice,r.cost])))}</section>`:''}
    <div class="row block"><h3>玩家如何走到这一步</h3>${a('#journey','逐步查看实机画面 →')}</div>${steps()}
    ${excerpts(data.tradeoffs)}`;
}
function choose(i){
  choice=i;
  const r=example.rows[i];
  document.querySelectorAll('[data-choice]').forEach((el,n)=>el.setAttribute('aria-pressed',n===i));
  $('.price').textContent=r.cost;
  $('.outcome').innerHTML=`<div class="row"><b>晶化林床 · 主源点数</b><span class="big">${example.rows[0].points} → ${r.points}</span></div>
    <div class="routes"><div class="route">以后回到林床<b>${esc(r.home)}</b><p>视距 ${r.sight.toFixed(2)} 米<br>${r.patrol?'巡兵在 '+r.patrol.toFixed(2)+' 米内察觉':'巡兵不再主动攻击'}</p></div>
    <div class="route">下一趟去余烬脊<b>${esc(r.away)}</b><p>巡兵一击 ${r.hit} 点<br>${r.twice?'两击后剩 '+r.twice+' 点生命':'连续两击致死'}</p></div></div>`;
}
function steps(n){
  return `<div class="steps">${join(journey,(s,i)=>`<a class="${i===n?'on':''}" href="#journey/${i}">${pad(i)}　${esc(s.title)}</a>`)}</div>`;
}
const refs = paths => `<div class="refs">${join(paths,p=>source(p))}</div>`;
const rule=(key)=>`<a class="rule" href="#rules/${esc(key)}"><code>${esc(key)}　↗</code>${esc(rules[key])}</a>`;
function scene(n,p){
  const s=journey[n],file=s.photos[p]||s.photos[0];
  return `${kicker('从出发到再出发')}<div class="row"><h2>${esc(s.title)}</h2>${a('#journey/'+((n+1)%journey.length),n===journey.length-1?'回到出发口 ↺':'下一步 →')}</div>${steps(n)}
  <div class="scene">${file?`<figure><button class="photo" data-zoom="${esc(file)}">${image(file)}</button>
    <figcaption><span>${esc(caption(file))}　⤢</span>${ev?stamp(ev):''}</figcaption>
    ${s.photos.length>1?`<div class="thumbs">${join(s.photos,(f,i)=>`<button aria-pressed="${f===file}" title="${esc(caption(f))}" data-photo="${n}/${i}">${image(f)}</button>`)}</div>`:''}</figure>`:''}
    <div><h3>${esc(s.section)}</h3><article>${esc(s.lead)}</article>${join(s.contracts,k=>rule(k))}</div></div>
    ${s.detail?details('展开这一步的完整规则',`<article>${prose(s.detail)}</article>`):''}
    ${details('查阅实现、回归测试与原始证据',`<div class="grid"><div>${source(data.spec,s.section)}${refs(s.code)}</div><div>回归测试${refs(s.tests)}<br>原始证据${refs(s.proof)}</div></div>`)}
    ${ev?`<p class="note">${freshness(ev)}。${esc(ev.limitations)}</p>`:''}`;
}
function relationships(key){
  const subset=journey.filter(s=>!key||s.contracts.includes(key));
  return `<div class="row"><h2>${key?esc(key):'设计原则'}</h2>${key?a('#rules','全部原则 ↗'):source(data.spec,'打开规则原文 ↗')}</div>
  ${key?`<article><h3>${esc(rules[key])}</h3></article>`:''}
  <input type="search" aria-label="查找关联" placeholder="输入原则、文件名、函数名或测试名，反查受影响的环节">
  <div class="rules">${join(Object.keys(rules).filter(k=>!key||k===key),k=>{
    const group=subset.filter(s=>s.contracts.includes(k));
    return `<div data-rule="${k}">${key?'':rule(k)}<div class="links">${join(group,s=>a('#journey/'+journey.indexOf(s),s.title))}</div>
    ${details('实现和验证线索',`<div class="refs">${source(data.contractFile,k+' · 自动断言')}</div>${refs([...new Set(group.flatMap(s=>[...s.code,...s.tests,...s.proof]))])}`,!!key)}</div>`;
  })}</div><p id="empty" hidden>没有匹配的原则或关联文件。</p>
  <div class="block"><h3>关联系统</h3><p class="note">从 Game State 的功能依赖读取。选择一项可查看该系统的职责。</p>
  ${join([true,false],up=>`<div class="chips"><b>${up?'本系统依赖':'依赖本系统'}</b>${join(related.filter(f=>f.upstream===up),f=>`<button data-feature="${f.id}">${esc(f.title)}</button>`)}</div>`)}
  <div id="relation" aria-live="polite"></div></div>${excerpts(data.tradeoffs)}
  ${join(data.decisions,d=>details('设计取舍与历史版本',`<p>${esc(d.note)}</p>${join(d.entries.toReversed(),e=>details(e.id+' '+e.title,`<article>${prose(e.body)}</article>`))}${source(d.path,'决策原文')}`))}`;
}
function proof(){
  const rows=sample?.rows.filter(r=>r.grade===grade);
  const c=sample?.conditions;
  return `${kicker('有范围的历史记录')}<div class="row"><h2>${sample?'同一张地图，三种身体':'实测与待验证问题'}</h2>
  ${sample?`<div class="grades">${join(['low','medium','severe'],(g,i)=>`<button aria-pressed="${g===grade}" data-grade="${g}">${['低','中','重'][i]}污染</button>`)}</div>`:''}</div>
  ${sample?`<p class="note">晶化林床 · 地图种子 ${c.seed} · ${stamp(ev)}　${freshness(ev)}</p>
  <div class="stats">${join(rows,r=>`<div class="box stat"><h3>${!r.primary?'新档':(r.primary===c.world?'同源':'异源')+' '+r.points+' 点'}</h3>
  <p><b>${esc(r.result==='extract'?'撤离':r.result==='player_died'?'阵亡':r.result)}</b>　剩余生命 ${r.hp}</p>
  ${join([['视距',r.sightM.toFixed(2)+' 米'],['巡兵察觉',r.patrolSightM.toFixed(2)+' 米'],['移速',r.speedMps.toFixed(2)+' 米/秒'],['受到追击',(r.pursuitMs/1000).toFixed(1)+' 秒'],['带回薪柴',r.kindlingSettled]],([k,v])=>`<div class="row">${k}<b>${v}</b></div>`)}</div>`)}</div>
  <article>${esc(c.scope)}</article>${details('试验方法与取样时机',esc(c.method+c.measurement))}`:''}
  ${join(data.evidence,e=>`<article class="box">${kicker(stamp(e))}<p>${esc(e.scope)}</p><p class="note">${esc(e.limitations)}</p></article>`)}
  ${join(data.unknowns,x=>`<h3 class="block">${esc(x.title)}</h3><article>${prose(x.body)}</article>`)}
  <h3 class="block">实机画面</h3>${steps()}${details('原始图像与记录',refs([...new Set(journey.flatMap(s=>s.proof))]))}`;
}
function changes(){
  const metrics=(delta.comparisons||[]).flatMap(c=>c.metrics.filter(m=>m.previous!=null&&m.previous!==m.current).map(m=>[c.title,m.label,m.previous+m.unit,m.current+m.unit]));
  return `${kicker(delta.custom?'指定版本对比':'与实测版本对比')}<h2>${esc(delta.base?.slice(0,9))} → 生成时工作区</h2>
    <p class="note">离线快照不会自行更新。运行 <code>npm run state:guide -- --since HEAD</code> 可查看本次未提交改动。</p>
    ${delta.comparisons?`<section class="block"><h3>调参对玩家的影响</h3><p>${esc(delta.comparisonNote)}</p>
    ${metrics.length?table(['情境','变化','此前','现在'],metrics):'<article>没有可列出的同条件数值差异。</article>'}
    ${delta.changes.length?details('查看参数变化',table(['参数','此前','现在'],delta.changes.map(r=>[r.key,r.previous,r.current]))):''}
    ${details('逐项查看场景与当前数值',join(delta.comparisons,c=>details(c.title,`<p>${esc(c.condition)}</p>`+table(['项目','此前','现在'],c.metrics.map(m=>[m.label,m.previous==null?'—':m.previous+m.unit,m.current+m.unit])))))}
    <div class="links block">${source('data/assimilation.csv','同化参数')}${source('data/rift-field-pressure.csv','巡兵档位')}${source('data/rift-field-encounters.csv','视距环境系数')}</div></section>`:''}
    <h3 class="block">设计原则</h3>${!delta.hasRules?'<p>旧版本缺少可对照的原则编号。</p>':delta.rules.length?table(['编号','此前','现在'],delta.rules.map(r=>[r.id,r.previous,r.current])):'<p>原则正文没有变化。</p>'}
    <h3 class="block">${delta.custom?'本次关联':'待复核的关联'}</h3><article>${delta.affected.length?join(delta.affected,k=>rule(k)):'未发现需列出的关联原则。'}</article>
    ${details('相关实现与测试',refs([...delta.paths,...delta.tests]))}
    ${join(data.evidence,e=>`<p>${stamp(e)}　${freshness(e)}</p>`)}${excerpts(data.unknowns)}`;
}
function render(){
  const [name,k,p]=location.hash.slice(1).split('/');
  const page=Object.hasOwn(pages,name)?name:'choice';
  $('nav').innerHTML=join(Object.entries(pages),([key,label])=>`<a class="${page===key?'on':''}" href="#${key}">${label}</a>`);
  const sim=page==='sim';
  $('iframe').style.display=sim?'block':'none';
  $('iframe').hidden=!sim;
  if(sim&&!$('iframe').srcdoc) $('iframe').srcdoc=data.sim;
  $('main').hidden=sim;
  $('main').innerHTML=({choice:home,journey:()=>scene(journey[+k]?+k:0,+p),rules:()=>relationships(Object.hasOwn(rules,k)?k:null),proof,diff:changes,sim:()=>''})[page]();
  if(page==='choice'&&example) choose(choice);
  scrollTo(0,0);
}
document.addEventListener('input',e=>{
  if(!e.target.matches('input[type=search]'))return;
  const query=e.target.value.toLowerCase();
  document.querySelectorAll('[data-rule]').forEach(el=>{el.hidden=!el.textContent.toLowerCase().includes(query);});
  $('#empty').hidden=!!$('[data-rule]:not([hidden])');
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');if (!btn) return;
  const d=btn.dataset;
  if (d.choice!=null) choose(+d.choice);
  if (d.grade) {grade=d.grade;render();}
  if (d.photo) location.hash='journey/'+d.photo;
  if (d.feature) {
    const f=related.find(x=>x.id===d.feature);
    document.querySelectorAll('[data-feature]').forEach(el=>el.setAttribute('aria-pressed',el===btn));
    $('#relation').innerHTML=`<article class="box">${a('../atlas.html#'+f.id,f.id+' · '+f.title)}<p>${esc(f.summary)}</p></article>`;
  }
  if (d.zoom) {
    $('dialog img').src=images[d.zoom].url;
    $('dialog span').textContent=caption(d.zoom);
    $('dialog').showModal();
  } else if (btn.closest('dialog')) $('dialog').close();
});
document.title=title+' · Game State';
$('footer').innerHTML=`${esc(id)} · 生成时的离线快照　${data.review==='review'?'<span class="warn">有变动待复核</span>':''}${source(data.spec,'设计原文')}${a('../atlas.html#'+id,'游戏地图')}${a('../README.md','更新方法')}`;
addEventListener('hashchange',render);
render();
