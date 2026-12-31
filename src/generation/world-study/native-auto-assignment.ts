/** Bounded initial assignment: coverage obligations and passage compatibility
 * are solved together. No object is moved after a complete plan is accepted. */
export interface NativeAutoAssignmentCandidate {
  readonly variable:number;
  readonly covers:Uint32Array;
}
export interface NativeAutoAssignmentOptions<T extends NativeAutoAssignmentCandidate> {
  readonly domains:readonly (readonly T[])[];
  readonly required:Uint32Array;
  readonly maxStates:number;
  readonly branchLimit:number;
  readonly compatible:(a:T,b:T)=>boolean;
  readonly connected:(candidate:T,depth:number)=>boolean;
  readonly complete:(assignment:readonly T[])=>boolean|{readonly conflicts:readonly number[];readonly reason:string};
  /** Optional stable branch order. Compatibility and coverage filters must
   * be independent of candidate order. Default callers retain input order. */
  readonly compare?:(a:T,b:T)=>number;
  readonly checkpoint:()=>void;
}
export function assignNativeAutoCoverage<T extends NativeAutoAssignmentCandidate>(options:NativeAutoAssignmentOptions<T>){
  const {domains,required,checkpoint}=options,words=required.length;
  const selected:T[]=[],assigned=new Uint8Array(domains.length);
  let states=0,backtracks=0,coveragePrunes=0,passagePrunes=0,completeChecks=0,uncoveredBit=-1;
  let exhausted=false,backjumps=0,lastRejection='';
  // Each word represents 32 ground samples. Most of the map has no coverage
  // requirement or has already been covered by an earlier choice.
  const requiredWords: number[] = [];
  for (let word = 0; word < words; word++) if (required[word]) requiredWords.push(word);
  const includes=(cover:Uint32Array,need:Uint32Array,indices:readonly number[])=>{
    for(const word of indices)if(((cover[word]!&need[word]!)>>>0)!==need[word]!)return false;
    return true;
  };
  const conflict=()=>new Set(selected.map(candidate=>candidate.variable));
  // Domains do not change outside the neighbourhood of the new obstacle.
  // Preserve those arrays by identity, including their coverage union.
  const unionsByDomain = new WeakMap<readonly T[], Uint32Array>();
  const coverageOf = (domain: readonly T[], variable: number) => {
    let union = unionsByDomain.get(domain);
    if (union) return union;
    union = new Uint32Array(words);
    // Pair filtering and forced coverage only remove candidates. The initial
    // union bounds every subset, even after backtracking into a different
    // branch. Keep the original word IDs so missing bits still name the
    // same point. No assumption about the spatial order of the candidates.
    const initial = unionsByDomain.get(domains[variable]!);
    let first = 0, end = requiredWords.length;
    if (initial) {
      while (first < end && !initial[requiredWords[first]!]) first++;
      while (end > first && !initial[requiredWords[end - 1]!]) end--;
    }
    for (const candidate of domain) for (let i = first; i < end; i++) {
      const word = requiredWords[i]!;
      union[word] = union[word]! | candidate.covers[word]!;
    }
    unionsByDomain.set(domain, union);
    return union;
  };
  const search=(covered:Uint32Array, previous: readonly (readonly T[])[]):Set<number>|null=>{
    checkpoint();
    if(selected.length===domains.length){
      completeChecks++;if(!includes(covered,required,requiredWords))return conflict();
      const result=options.complete(selected);if(result===true)return null;
      if(result===false)return conflict();lastRejection=result.reason;return new Set(result.conflicts);
    }
    const last = selected[selected.length - 1];
    const compatible = last ? previous.map((domain, index) => {
      if (assigned[index]) return [];
      // Most domains lie wholly outside the new footprint. Allocate a new
      // list only at the first exclusion. Keep pair checks in original order.
      let remaining: T[] | undefined;
      for (let i = 0; i < domain.length; i++) {
        const candidate = domain[i]!;
        if (!options.compatible(candidate, last)) remaining ??= domain.slice(0, i);
        else remaining?.push(candidate);
      }
      return remaining ?? domain;
    }) : previous;
    // Forced coverage is local to this search node. Pass only pairwise
    // exclusions to the next level so prune reasons and order stay identical.
    const pending = compatible.slice();
    const need = new Uint32Array(words), active: number[] = [];
    for (const word of requiredWords) {
      need[word] = required[word]! & ~covered[word]!;
      if (need[word]) active.push(word);
    }
    // Forward checking: a point must remain coverable, and if only one
    // remaining object can cover it, that object's domain must honor it.
    for(let pass=0;pass<domains.length;pass++){
      const once=new Uint32Array(words),multiple=new Uint32Array(words),unions: Uint32Array[] = [];
      for(let variable=0;variable<domains.length;variable++)if(!assigned[variable]){
        if(!pending[variable]!.length){passagePrunes++;return conflict();}
        const union = coverageOf(pending[variable]!, variable);
        unions[variable] = union;
        for(const word of active){multiple[word]=multiple[word]!|(once[word]!&union[word]!);once[word]=once[word]!|union[word]!;}
      }
      // If all needed bits in a word have multiple possible owners, it
      // cannot force a choice in any domain this pass. Recompute after
      // each reduction, since unique ownership may then have changed.
      const uniqueWords: number[] = [];
      for (const word of active) {
        const missing = (need[word]! & ~once[word]!) >>> 0;
        if (missing) {
          uncoveredBit=word*32+31-Math.clz32(missing&-missing);coveragePrunes++;return conflict();
        }
        if (need[word]! & ~multiple[word]!) uniqueWords.push(word);
      }
      if (!uniqueWords.length) break;
      let reduced=false;
      const forced = new Uint32Array(words), forcedWords: number[] = [];
      for(let variable=0;variable<domains.length;variable++)if(!assigned[variable]){
        forcedWords.length = 0;
        for (const word of uniqueWords) {
          forced[word] = need[word]! & unions[variable]![word]! & ~multiple[word]!;
          if (forced[word]) forcedWords.push(word);
        }
        if (!forcedWords.length) continue;
        const old = pending[variable]!;
        const remaining = old.filter(candidate => includes(candidate.covers, forced, forcedWords));
        if (!remaining.length) { coveragePrunes++; return conflict(); }
        if (remaining.length !== old.length) { pending[variable] = remaining; reduced = true; }
      }
      if(!reduced)break;checkpoint();
    }
    let variable=-1;
    for(let index=0;index<domains.length;index++)if(!assigned[index]&&(variable<0||pending[index]!.length<pending[variable]!.length))variable=index;
    const causes=new Set<number>();
    // Filtering preserves insertion order. Sorting the survivors of this
    // branch is therefore equivalent to sorting each full domain up front.
    const choices = pending[variable]!;
    const ordered = options.compare && choices.length > 1 ? [...choices].sort(options.compare) : choices;
    for(const candidate of ordered.slice(0,options.branchLimit)){
      checkpoint();if(states>=options.maxStates){exhausted=true;return conflict();}states++;
      if(!options.connected(candidate,selected.length)){passagePrunes++;continue;}
      selected.push(candidate);assigned[variable]=1;
      const next = covered.slice();
      for (const word of active) next[word] = covered[word]! | candidate.covers[word]!;
      const rejected=search(next,compatible);if(rejected===null)return null;
      selected.pop();assigned[variable]=0;backtracks++;
      if(exhausted)return rejected;
      // A completed layout reports which assignments can affect its failed
      // region. Do not enumerate unrelated suffixes of that same layout.
      if(!rejected.has(variable)){backjumps++;return rejected;}
      for(const cause of rejected)if(cause!==variable)causes.add(cause);
    }
    return causes.size?causes:conflict();
  };
  const accepted=search(new Uint32Array(words),domains)===null;
  return {accepted,assignment:accepted?[...selected]:[],states,backtracks,coveragePrunes,passagePrunes,completeChecks,uncoveredBit,exhausted,backjumps,lastRejection};
}
