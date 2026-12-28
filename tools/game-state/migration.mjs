// Read-only reconciliation of the last file-oriented atlas. This computation
// uses only a historical model. No command promotes historical evidence.
import {createHash} from 'node:crypto';
const sum = paths => createHash('sha256').update([...paths].sort().join('\n')).digest('hex');

export function accountLegacy(model) {
  const {snapshot, fingerprints, diagnostics, meta}=model;
  if (!snapshot || diagnostics.errors.length) throw Error('旧索引或基线有结构错误');
  const groups=new Map(), kinds=new Map();
  const retired=[], scope=[];
  for (const path of diagnostics.stale) {
    const kind=path.startsWith('inventory:')?'扫描清单变化':
      !snapshot.files[path]?'进入跟踪范围':!fingerprints[path]?'移出跟踪范围':'已有文件内容变化';
    if (!fingerprints[path] && snapshot.files[path]) retired.push(path);
    if(path.startsWith('inventory:'))scope.push(path.slice(10));
    const group=kind==='扫描清单变化'||kind==='移出跟踪范围'?kind:
      path.startsWith('docs/art/')?'美术资料':path.startsWith('docs/qa/')?'验证记录和产物':
      path.startsWith('tools/')?'工具与自动检查':path.startsWith('docs/specs/')?'系统规格':
      path.startsWith('src/generated/')?'派生代码':path.startsWith('data/')?'策划表':
      /^src\/(dev|gym)\//.test(path)?'开发与试验入口':path.startsWith('src/')?'运行时代码':
      path.startsWith('docs/')?'其他文档与登记':'构建、启动和其他文件';
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(path);
    kinds.set(kind,(kinds.get(kind)??0)+1);
  }
  const unowned=diagnostics.unowned.map(s=>s.slice(s.indexOf(': ')+2)).sort();
  const changedEvidence=Object.fromEntries(model.evidence.filter(e=>model.evidenceFreshness[e.id].state==='changed')
    .map(e=>[e.id,e.revision]));
  return {revision:meta.revision,baseline:snapshot.capturedAt,total:diagnostics.stale.length,
    kinds:Object.fromEntries(kinds),groups:[...groups].map(([label,paths])=>({label,count:paths.length,digest:sum(paths)})),
    retired:retired.sort(),scope:scope.sort(),unowned,changedEvidence};
}

// Compute a second, disjoint count by disposition. It is possible for an
// unowned inventory entry to occur in the original file differences as well.
// The separate list of ownership gaps must never be added to the total.
export function reconcile(model,files,evidence) {
  const ledger=accountLegacy(model);
  const paths=new Map(files.map(row=>[row.path,row]));
  const archives=new Set(),local=new Set(evidence.flatMap(e=>e.localOnly??[]));
  for(const item of evidence.flatMap(e=>e.sources)){
    for(const member of item.members??[])archives.add(item.path.slice(0,item.path.lastIndexOf('/')+1)+member);
  }
  const buckets=new Map();
  for(const path of model.diagnostics.stale){
    const row=paths.get(path);
    const kind=path.startsWith('inventory:')?'核对扫描清单':
      ledger.retired.includes(path)?'已移除的旧入口与样式':
      path.startsWith('docs/game-state/')?'地图与知识登记':
      archives.has(path)?'定位到仓库中的归档':
      local.has(path)?'仅保留原日志出处':
      row?.status==='explicit'?'已关联功能或证据':row?.status==='rule'?'按模块归属':null;
    if(!kind)throw Error('尚未处理的历史来源 '+path);
    if(!buckets.has(kind))buckets.set(kind,[]);
    buckets.get(kind).push(path);
  }
  const assignments={};
  for(const path of ledger.unowned){
    const row=paths.get(path);
    if(!row?.primary||!row.owners.includes(row.primary))throw Error('仍缺少主责功能 '+path);
    (assignments[row.primary]??=[]).push(path);
  }
  return {...ledger,dispositions:[...buckets].map(([label,paths])=>({label,count:paths.length,digest:sum(paths)})),
    assignments};
}

export function validateLedger(ledger, start, files) {
  if (ledger.revision!==start || [ledger.groups,ledger.dispositions].some(list=>
      list.reduce((n,x)=>n+x.count,0)!==ledger.total||list.some(x=>!Number.isInteger(x.count)||x.count<0||!/^[0-9a-f]{64}$/.test(x.digest))) ||
      sum(Object.values(ledger.assignments).flat())!==sum(ledger.unowned) ||
      Object.values(ledger.kinds).reduce((n,x)=>n+x,0)!==ledger.total)
    throw Error('旧来源核账范围与复核起点不一致');
  const indexed=new Map(files.map(row=>[row.path,row]));
  return ledger.unowned.map(p=>indexed.get(p)).filter(row=>row?.owners.length && !['missing','ambiguous','unowned'].includes(row.status));
}
