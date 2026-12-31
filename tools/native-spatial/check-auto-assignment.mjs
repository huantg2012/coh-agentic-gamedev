import assert from 'node:assert/strict';
import {assignNativeAutoCoverage} from '../../src/generation/world-study/native-auto-assignment.ts';
const mask=(...bits)=>{const result=new Uint32Array(2);for(const bit of bits)result[bit>>>5]|=1<<(bit&31);return result;};
const candidate=(variable,name,bits)=>({variable,name,covers:mask(...bits)});
const a0=candidate(0,'a0',[0,31]),a1=candidate(0,'a1',[0]);
const b0=candidate(1,'b0',[32]),b1=candidate(1,'b1',[31,32]);
const input={domains:[[a0,a1],[b0,b1]],required:mask(0,31,32),maxStates:16,branchLimit:8,
  compatible:()=>true,connected:()=>true,checkpoint:()=>{},
  // Neither one-object change can open this passage: both choices must change.
  complete:selection=>selection.every(c=>c.name.endsWith('1'))};
const joint=assignNativeAutoCoverage(input);
assert(joint.accepted);
assert.deepEqual(joint.assignment.map(c=>c.name),['a1','b1']);
assert(joint.backtracks>0);
assert.deepEqual(assignNativeAutoCoverage(input),joint,'Deterministic assignment including bit 31 and 32');
const impossible=assignNativeAutoCoverage({...input,required:mask(0,31,32,33)});
assert.equal(impossible.accepted,false);
assert.equal(impossible.states,0,'Uncoverable space is rejected before placement');
assert.equal(impossible.uncoveredBit,33);
const forced=assignNativeAutoCoverage({...input,complete:()=>true,domains:[[a1],[b0,b1]]});
assert(forced.accepted);
assert.equal(forced.states,2,'Unique responsibility removes an insufficient candidate before search');
assert(forced.assignment.includes(b1));
// First only A can cover 0. Choosing it leaves bit 31 solely to B,
// then bit 32 solely to C. Preserve both reductions across the word boundary.
const cascade = assignNativeAutoCoverage({
  ...input, complete: () => true, required: mask(0, 31, 32, 33),
  domains: [[a1, candidate(0, 'a2', [31])], [b0, candidate(1, 'b2', [31])],
    [candidate(2, 'c0', [33]), candidate(2, 'c1', [32, 33])]],
});
assert.deepEqual(cascade.assignment.map(c => c.name), ['a1', 'b2', 'c1']);
assert.equal(cascade.states, 3);
// Missing words can occur between obligations and after earlier choices
// have satisfied an entire region. Those gaps must not shift diagnostic IDs.
const sparse = bits => Uint32Array.of(0, bits[0], 0, 0, bits[1], 0);
const sparseInput = {
  ...input,
  required: sparse(input.required),
  domains: input.domains.map(domain => domain.map(c => ({ ...c, covers: sparse(c.covers) }))),
};
const scattered = assignNativeAutoCoverage(sparseInput);
assert.deepEqual(scattered.assignment.map(c => c.name), joint.assignment.map(c => c.name));
assert.equal(scattered.states, joint.states);
assert.equal(assignNativeAutoCoverage({ ...sparseInput, required: sparse(mask(0,31,32,33)) }).uncoveredBit, 129);
// The second domain can only affect the two middle words. Its left subset
// fails a complete layout; the next branch must still see the right subset.
function highBits(...words) {
  const mask = new Uint32Array(10);
  for (const word of words) mask[word] = 0x80000000;
  return mask;
}
const alternate = assignNativeAutoCoverage({
  ...input, required: highBits(0, 3, 6, 9),
  domains: [
    [{ ...a0, covers: highBits(0, 6, 9) }, { ...a1, covers: highBits(0, 3, 9) }],
    [{ ...b0, covers: highBits(3) }, { ...b1, covers: highBits(6) }],
  ],
  compatible: (a, b) => a.name[1] === b.name[1],
});
assert.equal(alternate.completeChecks, 2);
assert.deepEqual(alternate.assignment.map(c => c.name), ['a1', 'b1']);

// Compare only alternatives still eligible at a branch. Respect the branch
// limit after ranking and keep input order for equal scores, even on retry.
const reverse = (a, b) => Number(b.name[1]) - Number(a.name[1]);
const ranked = { ...input, branchLimit: 1, compare: reverse };
assert.deepEqual(assignNativeAutoCoverage(ranked), assignNativeAutoCoverage({
  ...input, branchLimit: 1, domains: input.domains.map(domain => [...domain].sort(reverse)),
}));
assert.deepEqual(assignNativeAutoCoverage({ ...input, compare: () => 0 }), joint);
assert.deepEqual(input.domains, [[a0, a1], [b0, b1]], 'Ranking must not reorder parent domains');
assert.deepEqual(assignNativeAutoCoverage({
  ...input, domains: [[a1], [b0, b1]], complete: () => true,
  compare: () => assert.fail('A forced placement needs no ranking'),
}), forced);

const noNeeds = assignNativeAutoCoverage({ ...sparseInput, required: new Uint32Array(6), connected: () => false });
assert.equal(noNeeds.accepted, false, 'Even a fully covered map still needs navigable passages');
const cut=assignNativeAutoCoverage({...input,connected:c=>c!==b1});
assert.equal(cut.accepted,false,'Coverage never overrides passage rejection');
const exhausted=assignNativeAutoCoverage({...input,maxStates:1});
assert.equal(exhausted.accepted,false);
assert.equal(exhausted.states,1);
assert(exhausted.exhausted);
let visits=0;
const targeted=assignNativeAutoCoverage({...input,
  complete:selection=>{visits++;return selection.find(c=>c.variable===0).name==='a1'?true:{conflicts:[0],reason:'passage-at-a'};}});
assert(targeted.accepted);
assert.equal(visits,2,'A failure at the first object skips unrelated choices of the last object');
assert(targeted.backjumps>0);
console.log('Joint initial assignment: coordinated choice, exact bit masks, forward coverage, passage veto, determinism and bounded work passed');
