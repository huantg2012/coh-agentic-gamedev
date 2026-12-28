const $ = (s, within=document) => within.querySelector(s);
const all = (s, within=document) => [...within.querySelectorAll(s)];
const {atlas,features,evidence,guides,health,meta,freshness,files,warnings,inventory}=JSON.parse($('#atlas-data').textContent);
const {project,domains,constraints}=atlas;
const overview=project.overview||{};
const byId = list => new Map(list.map(x=>[x.id,x]));
const byFeature=byId(features), byDomain=byId(domains), byEvidence=byId(evidence), byHealth=byId(health.features);
const guide=guides.find(g=>g.id==='COH-F054' && g.images);
const root=$('#surface'), manual=$('#manual');
const showGuide=guide && mountReader(manual,guide,source);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const join = (list,fn) => (list||[]).map(fn).join('');
const serial = i => String(i+1).padStart(2,'0');
const mode = {unknown:'接入待核实',design:'仅有设计',dev:'开发接入',production:'正式接入',retired:'已停用'};
const progress = {active:'推进中',paused:'已挂起',settled:'本轮已收口'};
const coverage = {mapped:'已登记',unreviewed:'尚未梳理','not-applicable':'不适用'};
const kind = {source:'静态核查',automated:'自动检查',runtime:'运行验证',human:'人工体验'};
const result = {pass:'范围内通过',fail:'未通过',partial:'部分确认',unknown:'待确认'};
const role = {spec:'规则',code:'实现',data:'内容数据',test:'测试',decision:'决策',art:'美术',audio:'音频',doc:'文档与报告'};
const review = {ok:'无待复核变更',review:'待复核',error:'存在错误'};
const wording = {unchanged:'关联实现未变',changed:'实现有变动',unknown:'适用性待确认'};
const selected = yes=>yes?'aria-current="page"':'';
const chip = (label,variant='')=>`<span class="badge ${variant}">${esc(label)}</span>`;
const heading = (title,subtitle='')=>`<div class="map-title"><h1>${esc(title)}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div>`;
const fold = (title,contents,open=false)=>`<details class="fold" ${open?'open':''}><summary>${esc(title)}</summary>${contents}</details>`;
const bullets = list=>`<ul class="reading">${join(list,x=>`<li>${esc(x)}</li>`)}</ul>`;
const link = (url,label,attributes='')=>`<a href="#${esc(url)}" ${attributes}>${esc(label)}</a>`;
const matching = (raw,text) => raw.trim().toLowerCase().split(/\s+/).every(term=>text.includes(term));
const reverse = id=>features.filter(f=>f.dependsOn.includes(id));
const records = f=>f.evidence.map(id=>byEvidence.get(id)).filter(Boolean);
const current = e=>freshness[e.id]||{state:'unknown',changed:[]};
const attention=f=>['review','error'].includes(byHealth.get(f.id)?.status);
function source(path,label=path){
  const safe=typeof path==='string' && !/^[a-z\d+.-]+:|[\\\x00-\x1f]/i.test(path)
    && path.split('/').every(s=>s&&s!=='.'&&s!=='..');
  return safe ? `<a class="file" href="../../${esc(path.split('/').map(encodeURIComponent).join('/'))}">${esc(label)}</a>` : esc(label);
}
const fileList = refs=>`<ul class="file-list">${join(refs,s=>`<li>${s.role?chip(role[s.role]||s.role):''}<div>${source(s.path||s)}${s.note?`<p>${esc(s.note)}</p>`:''}</div></li>`)}</ul>`;
function featureLinks(ids,route='') {
  return `<div class="feature-links">${join(ids.filter(id=>byFeature.has(id)),id=>{
    const f=byFeature.get(id);
    return link(route+id,f.title,`data-jump="${esc(id)}" title="${esc(f.id)}"`);
  })}</div>`;
}

// Overview follows the authored player's journey. No status summary here
// is inferred from the mere presence of a guide or screenshot.
let stage=0;
function loopStep(index){
  stage=index;
  all('[data-stage]').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
  const item=overview.loop[index];
  $('#loop-step').innerHTML=`<p>${esc(item.text)}</p>${featureLinks(item.features)}`;
}
function home() {
  const cover=Object.entries(guide?.images||{}).find(([path])=>path.endsWith('/contact-field.png'))?.[1];
  const sections=(title,list,css)=>!list?.length?'':`<section class="overview-section"><h2>${title}</h2>
    <div class="${css}">${join(list,item=>`<article><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p>${featureLinks(item.features)}</article>`)}</div></section>`;
  root.innerHTML=`<section class="hero overview-cover">
    ${cover?`<img src="${esc(cover.url)}" alt="守灯人提灯踏入晶化林床">`:''}
    <div class="intro"><div class="kicker">COH　/　游戏全貌</div>
      <h1>${esc(overview.title||project.title)}</h1><p>${esc(overview.intro||project.summary)}</p>
      <div class="hero-links">${link('systems','浏览 '+features.length+' 项功能　→')}${guide?link(guide.id,guide.title+'　↗','class="guide-link"'):''}</div>
    </div></section>
    ${overview.loop?.length?`<section class="overview-section loop"><div class="row"><h2>核心循环</h2><small>选择一步，查看相关系统</small></div>
      <div class="loop-steps" role="group" aria-label="核心循环" style="--stages:${overview.loop.length}">${join(overview.loop,(item,i)=>
        `<button data-stage="${i}"><span>${serial(i)}</span>${esc(item.title)}</button>`)}</div>
      <div id="loop-step" aria-live="polite"></div></section>`:''}
    ${sections('玩家体验',overview.experience,'experience')}
    ${sections('成长与取舍',overview.growth,'growth')}
    ${overview.sources?.length?fold('设计与实测来源',fileList(overview.sources)):''}`;
  if (overview.loop?.length) loopStep(stage);
}

let filters='', lastRelation=features[0].id, lastGuide=guide?.id, guideReference;
const domainLink=id=>'systems?domain='+encodeURIComponent(id);
const domainName=f=>byDomain.get(f.domain)?.title||f.domain;
const options = object=>join(Object.entries(object),([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`);
const guideIndex=guide?[guide.title,guide.purpose,guide.contractFile,...Object.entries(guide.rules).flat(),
  ...guide.journey.flatMap(s=>[s.title,s.section,s.lead,...s.code,...s.tests,...s.proof])].join(' '):'';
const searches = new Map(features.map(f=>[f.id,[f.id,f.title,f.summary,domainName(f),...f.entryPoints,...f.unknowns,
  ...f.sources.map(s=>s.path),...f.evidence,...constraints.filter(c=>c.featureIds.includes(f.id)).map(c=>c.id),
  f.id===guide?.id?guideIndex:''].join(' ').toLowerCase()]));
function systems(params) {
  root.innerHTML=`<section class="systems">
    <div class="row">${heading('系统浏览')}<span id="result-count" aria-live="polite"></span></div>
    <form id="filters" role="search">
      <label>查找功能、规则、代码或证据<input type="search" id="search" name="q" autocomplete="off" placeholder="名称、编号、入口、文件路径…"></label>
      <label>领域<select id="domain-filter" name="domain"><option value="">全部领域</option>${options(Object.fromEntries(domains.map(d=>[d.id,d.title])))}</select></label>
      <label>接入状态<select id="delivery-filter" name="delivery"><option value="">全部接入状态</option>${options(mode)}</select></label>
      <label>工作进度<select id="work-filter" name="work"><option value="">全部工作进度</option>${options(progress)}</select></label>
      <div class="filter-last"><label><input type="checkbox" id="attention-filter" name="attention" value="1">仅待复核（${features.filter(attention).length}）</label><button type="reset">重置</button></div>
    </form>
    <div class="catalog">
      <aside aria-label="按领域浏览">
        ${link('systems','全部领域',`data-domain-select=""`)}
        ${join(domains,d=>`<a href="#${domainLink(d.id)}" data-domain-select="${esc(d.id)}">${esc(d.title)}<small>${features.filter(f=>f.domain===d.id).length}</small></a>`)}
      </aside>
      <section>
        <div id="domain-description"></div>
        <div id="feature-list">${join(features,f=>`<a class="feature-link" href="#${esc(f.id)}" data-feature="${esc(f.id)}">
          <div><small>${esc(domainName(f))}</small><h3>${esc(f.title)}${f.id===guide?.id?chip('玩法导览','green'):''}${attention(f)?chip('待复核','amber'):''}</h3>
          <p>${esc(f.summary)}</p></div>
          <div class="row-meta"><code>${esc(f.id)}</code><span>${esc(mode[f.delivery])} · ${esc(progress[f.work])}</span><small>${records(f).length} 条记录</small></div>
        </a>`)}</div>
        <p id="empty-list" class="empty" hidden>没有符合条件的功能。${link('systems','清除全部筛选')}</p>
      </section>
    </div>
    <p class="explain">“待复核”只统计当前来源变动。历史实测的版本、范围与局限请查看各功能的证据。</p>
  </section>`;
  const form=$('#filters');
  for(const el of form.elements) {
    const value=params.get(el.name);
    if(!value) continue;
    if(el.type==='checkbox') el.checked=value==='1';
    else el.value=value;
  }
  form.addEventListener('input',filter);
  form.addEventListener('submit',e=>e.preventDefault());
  form.addEventListener('reset',()=>requestAnimationFrame(filter));
  filter();
}
function filter() {
  const params=new URLSearchParams();
  for(const [key,value] of new FormData($('#filters'))) if(value) params.set(key,value);
  filters=params.size?'?'+params:'';
  setHash('systems'+filters);
  const d=params.get('domain'),query=params.get('q')||'';
  const domain=byDomain.get(d);
  const exact=byFeature.get(query.trim().toUpperCase());
  all('[data-domain-select]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.domainSelect===(d||''))));
  let count=0;
  for (const el of all('#feature-list [data-feature]')) {
    const f=byFeature.get(el.dataset.feature);
    el.hidden=(d&&f.domain!==d)||['delivery','work'].some(key=>params.has(key)&&f[key]!==params.get(key))
      ||(params.has('attention')&&!attention(f))||(exact ? exact!==f : !matching(query,searches.get(f.id)));
    if(!el.hidden) count++;
  }
  $('#result-count').textContent=count+' / '+features.length+' 项功能';
  $('#empty-list').hidden=!!count;
  const description=$('#domain-description');
  if(description.dataset.domain!==(d||'')) {
    description.innerHTML=domain?fold(domain.title+' · '+coverage[domain.coverage],`<p>${esc(domain.note)}</p>`):'';
    description.dataset.domain=d||'';
  }
}

function relations(selectedId,target=root) {
  const f=byFeature.get(selectedId)||byFeature.get(lastRelation);
  lastRelation=f.id;
  const incoming=f.dependsOn.map(id=>byFeature.get(id)).filter(Boolean);
  const outgoing=reverse(f.id);
  const side=(title,list)=>`<div class="edge-list">
    <b>${title}　${list.length}</b>
    ${join(list,other=>`<a href="#relations/${esc(other.id)}" data-related="${esc(other.id)}">
      <span>${esc(other.title)}</span><code>${esc(other.id)}</code></a>`)}
    ${list.length?'':'<small>暂无登记</small>'}
  </div>`;
  target.innerHTML=`<section class="relations">
    <div class="row">${target===root?heading('系统关系'):''}
      <select id="relationship-focus" aria-label="选择要查看的功能">${options(Object.fromEntries(features.map(x=>[x.id,x.id+'　'+x.title])))}</select>
    </div>
    <p class="explain">两组功能分别列出当前系统需要哪些功能，以及哪些功能需要它。选择其中一项可继续查看依赖。</p>
    <div class="flow">
      ${side('它依赖的功能',incoming)}
      <article class="node"><code>${esc(f.id)}</code><h2>${esc(f.title)}</h2>
        <p>${esc(f.summary)}</p>${link(f.id,'查看系统详情　→')}</article>
      ${side('依赖它的功能',outgoing)}
    </div>
  </section>`;
  $('#relationship-focus').value=f.id;
  $('#relationship-focus').onchange=e=>{location.hash='relations/'+e.target.value;};
}

function decision(c) {
  return `<article class="constraint"><div><code>${esc(c.id)}</code> ${chip(c.status==='active'?'当前有效':'已被替代')}</div>
    <p>${esc(c.statement)}</p>${c.supersededBy?`<small>替代记录　${esc(c.supersededBy)}</small>`:''}
    ${c.source?fileList([c.source]):''}</article>`;
}
function statusBadge(status) {
  return status?chip(review[status]||status,status==='ok'?'green':'amber'):'';
}
function reviewNote(item) {
  if(!item) return '';
  return `<div class="review-note">知识登记 ${statusBadge(item.status)}
    ${item.reasons?.length?bullets(item.reasons):''}
    ${item.paths?.length?fold('相关变动 · '+item.paths.length,fileList(item.paths)):''}</div>`;
}
function record(f) {
  const topics=constraints.filter(c=>c.featureIds.includes(f.id));
  const upstream=f.dependsOn, downstream=reverse(f.id).map(x=>x.id);
  const entries=f.entryPoints.map(text=>`<li>${esc(text)}</li>`);
  const known=f.sources.filter(s=>s.role==='spec');
  return `<div class="record-grid">
    <div>
      <section class="text-section"><h3>功能说明</h3><p>${esc(f.summary)}</p></section>
      <section class="text-section"><h3>入口与操作</h3>
        ${entries.length?`<ol class="reading">${entries.slice(0,2).join('')}</ol>`:'<p>尚未登记玩家入口。</p>'}
        ${entries.length>2?fold('其余 '+(entries.length-2)+' 条入口说明',`<ol class="reading" start="3">${entries.slice(2).join('')}</ol>`):''}
      </section>
      ${f.unknowns.length?fold('未确认的问题 · '+f.unknowns.length,bullets(f.unknowns)):''}
      ${topics.length?fold('约束与决策 · '+topics.length,join(topics,decision)):''}
      ${known.length?fold('设计规格 · '+known.length,fileList(known)):''}
    </div>
    <aside>
      ${reviewNote(byHealth.get(f.id))}
      <h3>系统关系</h3>
      ${upstream.length?`<p>依赖的功能</p>${featureLinks(upstream)}`:''}
      ${downstream.length?`<p>依赖本系统</p>${featureLinks(downstream)}`:''}
      ${link('relations/'+f.id,'查看关系图　→')}
    </aside></div>`;
}

function evidenceBody(e) {
  const info=current(e);
  return `<article class="evidence-body">
    <p class="explain">${esc(e.date)}　${esc(kind[e.kind])}　${esc(result[e.result])}</p>
    <h3>确认范围</h3><p>${esc(e.scope)}</p><h3>尚未覆盖</h3><p>${esc(e.limitations||'这条记录没有说明限制。')}</p>
    <div class="review-note">${chip(wording[info.state]||wording.unknown,info.state==='unchanged'?'green':'amber')}
      <p>记录版本　<code>${esc(e.revision)}</code></p><small>${esc(info.note)}</small>
      ${info.changed?.length?fold('有变化的关联文件 · '+info.changed.length,fileList(info.changed.map(i=>files[i]))):''}
    </div>
    ${e.sources.length?fold('证据与来源 · '+e.sources.length,fileList(e.sources),e.sources.length<10):''}
    ${join(e.sources.filter(s=>s.members),s=>fold('归档中的原始文件 · '+s.members.length,bullets(s.members)))}
    ${e.localOnly?.length?fold('仅本机留存的日志','<p>仓库内保留了当时的报告。原始日志未随仓库分发。</p>'+bullets(e.localOnly)):''}
  </article>`;
}

function evidenceList(f,recordId) {
  const items=records(f).reverse();
  const chosen=items.find(e=>e.id===recordId);
  if(!items.length) return '<p class="empty">此功能还没有验证记录。</p>';
  if(chosen) return `<div class="row"><h2>${esc(chosen.id)}</h2>${link(f.id+'/evidence','全部记录　→')}</div>${evidenceBody(chosen)}`;
  return `<div class="row">
    <p class="explain">${items.every(e=>e.kind==='source')?'目前只有静态核查。':''}记录的结论仅适用于当时的版本和验证范围。</p>
    <input type="search" class="local-search" placeholder="搜索证据、版本或关键词" aria-label="查找证据">
  </div><div class="log-list">${join(items,e=>`<a class="log-link" data-evidence="${esc(e.id)}" href="#${esc(f.id)}/evidence/${esc(e.id)}">
    <div class="line"><code>${esc(e.id)}</code><span>${esc(e.date)}</span><span>${esc(kind[e.kind])}</span>
    ${chip(result[e.result],e.result==='pass'?'':'amber')}${chip(wording[current(e).state],current(e).state==='unchanged'?'green':'amber')}</div>
    <p>${esc(e.scope)}</p></a>`)}</div>
    <p id="no-logs" class="empty" hidden>没有匹配的证据。</p>`;
}
function sourcesPane(refs,tests) {
  if(!refs.length) return `<p class="empty">此功能尚未直接登记${tests?'测试':'来源'}文件。</p>`;
  return `<div class="row"><div class="line">${join([...new Set(refs.map(s=>s.role))],key=>
    `<button data-role="${esc(key)}" aria-pressed="false">${esc(role[key]||key)} ${refs.filter(s=>s.role===key).length}</button>`)}</div>
    <input type="search" class="local-search" placeholder="按路径或说明查找" aria-label="查找来源">
  </div>
  <p id="source-count" class="explain" role="status"></p><div id="files"></div>
  <button id="more-sources">加载更多</button>`;
}
function initSources(refs) {
  const query=$('.local-search',root);
  if(!query) return;
  let limit=80;
  const buttons=all('[data-role]',root);
  function display() {
    const selected=buttons.find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.role;
    const matches=refs.filter(s=>(!selected||s.role===selected)&&matching(query.value,[s.path,s.note].join(' ').toLowerCase()));
    $('#files').innerHTML=fileList(matches.slice(0,limit));
    $('#source-count').textContent=`显示 ${Math.min(matches.length,limit)} / ${matches.length} 个匹配文件`;
    $('#more-sources').hidden=matches.length<=limit;
  }
  buttons.forEach(b=>b.onclick=()=>{
    const active=b.getAttribute('aria-pressed')==='true';
    buttons.forEach(other=>other.setAttribute('aria-pressed',String(!active&&other===b)));
    limit=80;
    display();
  });
  query.oninput=()=>{limit=80;display();};
  $('#more-sources').onclick=()=>{limit+=80;display();};
  display();
}
function feature(f,sections) {
  const [section,more]=sections;
  const id=f.id;
  const provided=id===guide?.id;
  const tests=f.sources.filter(s=>s.role==='test');
  const code=f.sources.filter(s=>s.role!=='test');
  const tabs={record:['系统登记'],code:['源码与资料',code.length],tests:['测试',tests.length],evidence:['证据',f.evidence.length],relations:['系统关系']};
  const tab=Object.hasOwn(tabs,section)?section:provided?'guide':'record';
  lastRelation=id;
  if(tab==='guide') lastGuide=[id,...sections].join('/');
  const counterpart=tab==='guide' ? link(id+'/record','系统登记与证据　↗','class="record-link"')
    : provided ? link(lastGuide,'打开玩法导览　→','class="record-link"')
    : id===guideReference ? link(lastGuide,'返回同化导览　→','class="record-link"') : '';
  const head=`<div class="crumbs">
    ${link('systems'+filters,'← 系统浏览','data-return')}
    <span>/</span>${link(domainLink(f.domain),domainName(f))}<span>/</span><code>${esc(f.id)}</code>
    ${counterpart}
  </div>`;
  root.dataset.detail=id;
  if(tab==='guide') {
    const note=attention(f)?`<div class="pending-guide">本系统有变动待复核。${link(id+'/diff','查看本轮影响 →')}</div>`:'';
    root.innerHTML=head+note;
    manual.hidden=false;
    showGuide(sections.join('/'));
    return;
  }
  const panes={record:()=>record(f),code:()=>sourcesPane(code,false),tests:()=>sourcesPane(tests,true),evidence:()=>evidenceList(f,more)};
  root.innerHTML=head+`<section class="record"><div class="record-heading">
    <h1>${esc(f.title)}</h1>
    <div class="line">${chip(mode[f.delivery],f.delivery==='production'?'green':'')}${chip(progress[f.work])}
    <small>${esc([...new Set(records(f).map(e=>kind[e.kind]))].join('　')||'还没有验证记录')}</small></div></div>
    <nav class="subnav" aria-label="系统详情">${join(Object.entries(tabs),([slug,[label,count]])=>
      `<a href="#${esc(id)}/${slug}" ${selected(tab===slug)}>${label}${count===undefined?'':`<span> ${count}</span>`}</a>`)}</nav>
    <div id="record-body"></div></section>`;
  if(tab==='relations') return relations(id,$('#record-body'));
  $('#record-body').innerHTML=panes[tab]();
  if(tab==='code'||tab==='tests') initSources(tab==='code'?code:tests);
  if(tab==='evidence'&&$('.local-search',root)) $('.local-search',root).oninput=e=>{
    const items=all('[data-evidence]',root);
    for(const row of items) row.hidden=!matching(e.target.value,JSON.stringify(byEvidence.get(row.dataset.evidence)).toLowerCase());
    $('#no-logs').hidden=items.every(row=>row.hidden);
  };
}

function status() {
  const healthGroups=health.groups||[];
  const unconfirmed=healthGroups.filter(g=>g.kind==='unconfirmed'||g.title.includes('尚未确认归属'));
  const assigned=healthGroups.filter(g=>!unconfirmed.includes(g));
  // The active inventory and ownership groups can contain thousands of files.
  // Defer building links until the corresponding disclosure opens.
  const lists=[];
  const paths=items=>items?.length?`<div data-paths="${lists.push(items)-1}"></div>`:'';
  const grouped=groups=>join(groups,g=>fold(g.title+' · '+g.count,paths(g.paths)));
  const counts=list=>`<dl>${join(list,item=>`<dt>${esc(item.label)}</dt><dd>${esc(item.count)}</dd>`)}</dl>`;
  const pending=new Set([...health.unowned,...unconfirmed.flatMap(g=>g.paths)]);
  const unresolved=health.features.filter(item=>item.status!=='ok');
  const inspection=health.features.length?health.features:features.map(f=>({id:f.id,status:null}));
  const counters=[
    ['登记领域',domains.length],['登记功能',features.length],['正式接入',features.filter(f=>f.delivery==='production').length],
    ['历史证据',evidence.length],['待复核或出错',unresolved.length],['待确认归属',pending.size]
  ];
  const healthRows=list=>`<div class="health-table">${join(list,item=>{
    const f=byFeature.get(item.id);
    if(!f) return '';
    return `<div class="health-row">
      ${link(f.id+'/record',f.id+'　'+f.title)}
      ${statusBadge(item.status)}
      ${item.reasons?.length?`<p>${esc(item.reasons.join('、'))}</p>`:''}
      ${item.paths?.length?fold('变动路径 · '+item.paths.length,fileList(item.paths)):''}
    </div>`;
  })}</div>`;
  root.innerHTML=`<section class="health">
    <div class="row">${heading('知识状态','这里核对的是功能登记、来源和版本变化。实际体验的验证范围请看各系统的证据。')}
    ${meta.revision?`<small>增量检查起点　<code title="${esc(meta.revision)}">${esc(meta.revision.slice(0,10))}</code></small>`:''}</div>
    <div class="metrics">${join(counters,([label,value])=>`<div><strong>${value}</strong>${esc(label)}</div>`)}</div>
    ${unresolved.length?`<h2>需要复核的功能</h2>${healthRows(unresolved)}`:''}
    ${health.unowned.length?fold('未归属文件 · '+health.unowned.length,fileList(health.unowned),true):''}
    ${grouped(unconfirmed)}
    ${fold('全部功能的复核状态 · '+inspection.length,healthRows(inspection))}
    ${assigned.length?`<h2>来源分组</h2>${grouped(assigned.slice(0,1))}
      ${assigned.length>1?fold('其他来源分组 · '+(assigned.length-1),grouped(assigned.slice(1))):''}`:''}
    ${health.migration?.length?fold('历史来源核账 · '+health.migration.reduce((total,item)=>total+item.count,0).toLocaleString('zh-CN')+' 项',`<p>旧地图逐文件计算差异。下列两表从不同角度核对同一批变化。历史实测保留各自的版本和局限。</p>
      <div class="grid"><section><h3>变化来自哪里</h3>${counts(health.migration)}</section>
      <section><h3>怎样处理</h3>${counts(health.dispositions)}
      ${source('docs/game-state/migration.json','查看历史清单与归属记录')}</section></div>`):''}
    <h2>覆盖范围</h2>
    ${fold('领域说明 · '+domains.length,join(domains,d=>`<article><h3>${link(domainLink(d.id),d.title)} ${chip(coverage[d.coverage])}</h3><p>${esc(d.note)}</p></article>`))}
    ${fold('文件覆盖清单 · '+inventory.length,join(inventory,g=>{
      const item=atlas.inventory?.find(x=>x.id===g.id)||g;
      return fold(g.title+' · '+g.count+' 个文件',`<p>${esc(item.include?.join('、'))}</p>
        ${item.exclude?.length?bullets(item.exclude):''}
        ${g.unowned?.length?fold('未归属 · '+g.unowned.length,fileList(g.unowned)):''}
        ${paths(g.files)}`);
    }))}
    ${fold('离线快照与来源',`<p>${esc(project.summary)}</p>
      <dl>${join([['增量检查起点',meta.revision],['登记时间',meta.generatedAt],['来源指纹',meta.fingerprint],['登记文件',meta.atlasPath]],
      ([label,val])=>val?`<dt>${label}</dt><dd><code>${esc(val)}</code></dd>`:'')}</dl>
      ${warnings.length?bullets(warnings):''}
      <p class="explain">页面离线打开时不会检测后续修改。${source('docs/game-state/README.md','查看更新方法')}</p>`)}
    </section>`;
  for(const el of all('[data-paths]',root)){
    const section=el.parentElement;
    section.ontoggle=()=>{
      if(!section.open) return;
      el.innerHTML=fileList(lists[el.dataset.paths]);
      section.ontoggle=null;
    };
  }
}

// Keep the URL sufficient for a deep link, and the local reading context
// (scroll, open disclosures, filters) for back/forward even under file://.
const pages = new Map();
let currentHash, currentContainer;
history.scrollRestoration='manual';
function setHash(hash) {
  const next='#'+hash;
  if(location.hash!==next) history.replaceState(null,'',next);
  currentHash=next;
}
function remember(){
  if(!currentContainer) return;
  const input=$('input[type=search]',currentContainer);
  pages.set(currentHash,{
    y:scrollY,
    open:all('details',currentContainer).map(d=>d.open),
    search:input?.value,
    role:$('[data-role][aria-pressed=true]',currentContainer)?.dataset.role,
    count:all('#files li',currentContainer).length,
    focus:all('a,button,input,select,summary',currentContainer).indexOf(document.activeElement)
  });
}
function restore(memory) {
  const input=$('input[type=search]',currentContainer);
  if(input && memory.search && !input.closest('#filters')){
    input.value=memory.search;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  if(memory.role) all('[data-role]',root).find(el=>el.dataset.role===memory.role)?.click();
  if(memory.count>80) {
    const more=$('#more-sources');
    for(let count=80; count<memory.count && more && !more.hidden; count+=80) more.click();
  }
  all('details',currentContainer).forEach((d,i)=>{
    if(memory.open[i]!=null) d.open=memory.open[i];
    if(d.open) d.ontoggle?.();
  });
  all('a,button,input,select,summary',currentContainer)[memory.focus]?.focus({preventScroll:true});
}
function showPage(){
  remember();
  const dialog=$('dialog',manual);
  if(dialog.open) dialog.close();
  currentHash=location.hash;
  const [path,rawQuery]=currentHash.slice(1).split('?');
  const [page,...parts]=path.split('/');
  const params=new URLSearchParams(rawQuery);
  const f=byFeature.get(page);
  if(!manual.hidden) guideReference=f?.id;
  if(!f) guideReference=undefined;
  const tab=f?'systems':['systems','relations','status'].includes(page)?page:'overview';
  all('#map-nav a').forEach(a=>{
    if(a.hash==='#'+tab) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  });
  delete root.dataset.detail;
  manual.hidden=true;
  $('#view',manual).replaceChildren();
  $('nav',manual).replaceChildren();
  if(f) feature(f,parts);
  else if(tab==='systems') systems(params);
  else if(tab==='relations') relations(parts[0]);
  else if(tab==='status') status();
  else home();
  document.title=(f?.title||$('#map-nav [aria-current]').textContent)+' · COH';
  currentContainer=manual.hidden?root:manual;
  $('#map-view').focus({preventScroll:true});
  const memory=pages.get(currentHash);
  if(memory) restore(memory);
  scrollTo(0,memory?.y||0);
  if(focusSearch) {
    $('#search')?.focus();
    focusSearch=false;
  }
}
let focusSearch=false;
function findSystem() {
  if($('#search')) { $('#search').focus(); $('#search').select(); return; }
  focusSearch=true;
  location.hash='systems'+filters;
}
$('.quick-search').onclick=e=>{e.preventDefault();findSystem();};
$('#map-nav a[href="#systems"]').onclick=e=>{
  if(filters && root.dataset.detail && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    location.hash='systems'+filters;
  }
};
$('.skip').onclick=e=>{e.preventDefault();$('#map-view').focus();};
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.target.closest('input,select,textarea,[contenteditable]')&&!$('dialog').open){
    e.preventDefault();
    findSystem();
  }
});
root.addEventListener('click',e=>{
  const button=e.target.closest('[data-stage]');
  if(button) loopStep(+button.dataset.stage);
});
window.addEventListener('hashchange',showPage);
showPage();
