/** Two moments of the same crossing: a last look back, then an entry in the pump hall ledger. */
export const returnStyles=`
#rift-result-backdrop {
  background:radial-gradient(ellipse at 42% 30%,#0b101116,#0708099e 67%,#040608d9),
    linear-gradient(0deg,#020506 5%,#060809ba 44%,transparent 80%);
  backdrop-filter:saturate(.66);animation:lamp-curtain .53s both;
}
#dom-ui-root:has(.result-manifest) #rift-result-backdrop {
  background:radial-gradient(ellipse at 49% 52%,#051011ab,#070e11d9 82%),linear-gradient(0deg,#030708f2,transparent 80%);
  backdrop-filter:saturate(.57) blur(1.4px)
}
#rift-result-panel {align-items:center;justify-content:flex-end;padding:35px 57px 78px;z-index:1001}
#rift-result-panel:has(.result-manifest) {padding-bottom:49px}
.result-story {width:100%;display:flex;align-items:center;flex-direction:column;text-align:center;min-height:0}
#rift-result-title {
  font:600 55px/1.35 var(--ui-title);letter-spacing:23px;text-indent:23px;color:#c8cbc6;
  animation:result-title .72s var(--ease-out) both;
}
@keyframes result-title {from {opacity:0;translate:0 -9px;filter:blur(4px)} to {opacity:1;translate:none;filter:none}}
#rift-result-panel:not([data-ending=death]) .panel-title {font-size:43px;letter-spacing:11px;text-indent:11px}
#rift-result-panel[data-ending=extract] .panel-title {color:#c6d9d3}
[data-result-narration] {font:500 15px/25px var(--ui-title);color:#bec9c6;letter-spacing:2px;
   margin:12px 0 0;max-width:695px;animation:press-arrive .47s .17s var(--ease-out) both}
.result-imprint {width:280px;min-height:36px;margin:12px 0 15px;background:url('/assets/print/fall.svg') center/contain no-repeat;
  animation:imprint-reveal .65s .14s var(--ease-out) both}
@keyframes imprint-reveal {from{clip-path:inset(0 49%)}to{clip-path:inset(0 0)}}
#rift-result-panel:not([data-ending=death]) .result-imprint {
  background:url('/assets/print/tide.svg') center/auto 34px no-repeat,
   var(--hair) left center/40% 1px no-repeat,var(--hair) right center/40% 1px no-repeat;
}
#rift-result-panel[data-ending=abandon] .result-imprint {background-image:url('/assets/print/lantern.svg'),var(--hair),var(--hair)}
.result-loss {font:500 14px/22px var(--ui-font);color:#d0d4cf;letter-spacing:1.2px;margin-bottom:16px}
.result-totals,.result-loss,.result-actions,.result-manifest {animation:press-arrive .42s var(--ease-out) .24s both}
.result-totals {display:flex;gap:31px;justify-content:center;color:#b8c4c1;line-height:23px;letter-spacing:.85px}
.result-totals b {color:var(--ivory);font:600 17px var(--ui-num);margin-left:10px}
.result-story:has(.result-assimilation) .result-imprint {margin:6px 0 9px;min-height:27px}
.result-assimilation {margin-top:11px;max-width:800px;color:var(--fog);font:500 13px/21px var(--ui-font);animation:press-arrive .42s var(--ease-out) .24s both}
.result-assimilation strong {color:var(--sea);font:500 14px/22px var(--ui-title);letter-spacing:.4px}
.result-assimilation p {margin:3px 0 0}
.result-assimilation+.receipt-tabs {margin-top:7px}
.result-actions {position:relative;display:flex;align-items:center;justify-content:center;width:680px;margin-top:37px;min-height:40px}
.result-actions [data-report-scroll] {position:absolute;left:0;color:var(--fog);font-size:12px}
#rift-result-panel #rift-result-continue {padding:5px 23px;transition:translate .2s}
#rift-result-continue:hover {translate:0 -2px}
#rift-result-continue:hover .press-command {color:#f4f7ee}
.result-manifest {margin:22px 0 0;width:688px;max-height:225px;text-align:left;background:var(--hair) top center/100% 1px no-repeat}
.receipt-tabs{display:flex;gap:10px 30px;justify-content:center;margin-top:15px}
.receipt-tabs button{cursor:pointer;display:flex;gap:8px;align-items:center;padding:6px 6px 8px;border:0;background:none;color:var(--fog);font:600 14px var(--ui-title);letter-spacing:.1em}
.receipt-tabs button[aria-pressed=true],.receipt-tabs button:hover{color:var(--ivory);box-shadow:inset 0 -2px var(--sea)}
.receipt-tabs kbd{font:500 12px/18px var(--ui-num);border:1px solid #95c1bd55;border-radius:3px;width:19px}
.result-manifest.gear-manifest{height:204px;margin-top:0}
.gear-fact{display:grid;grid-template-columns:105px 1fr;gap:0 12px;padding:8px 0;font:500 14px/23px var(--ui-font);letter-spacing:.45px;color:#d0d8d6}
.gear-fact+.gear-fact{border-top:1px solid #accabe18}
[data-receipt-page="2"] .gear-fact{grid-template-columns:185px 1fr}
.gear-fact b{font:600 14px/23px var(--ui-title);color:var(--sea)}
.gear-fact span{font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.result-manifest+.result-actions {margin-top:24px}
.result-manifest>div {padding:13px 15px 10px 12px}
.result-manifest section {display:grid;grid-template-columns:102px 1fr;align-items:start;padding:6px 0}
.result-manifest h3 {font:600 15px/25px var(--ui-title);letter-spacing:1.5px;color:var(--fog);padding-top:6px}
.result-manifest ul {display:flex;list-style:none;align-items:center;flex-wrap:wrap;gap:7px 23px}
.result-manifest li {display:flex;align-items:center;gap:10px;min-height:37px;font:600 16px/24px var(--ui-title);letter-spacing:1px}
.result-manifest .kit-list li {min-height:29px;font-size:15px;gap:8px}
.result-manifest .kit-list h3 {padding-top:2px}
.result-manifest .kit-list:is([data-state=lost],[data-state=broken]) h3 {color:var(--rust)}
.result-manifest small,.result-manifest p {font:500 12px/20px var(--ui-font);color:var(--fog);letter-spacing:.5px}
.result-manifest p {margin:4px 0 8px 102px}
.result-manifest .receipt-long {display:block}
.receipt-long li {align-items:baseline;padding:5px 0}
.receipt-long li>span {flex:none}
:is(#impact-result-panel,#rift-result-panel) img {object-fit:contain;filter:drop-shadow(0 2px 2px #0006)}
:is(#impact-result-panel,#rift-result-panel) .scroll-area.more-below {
  mask-image:linear-gradient(#000 calc(100% - 16px),transparent)
}
:is(#impact-result-panel,#rift-result-panel) .scroll-area.more-above:not(.more-below) {
  mask-image:linear-gradient(transparent,#000 12px)
}
#impact-backdrop {background:linear-gradient(100deg,#061011eb,#051113aa,#091517bd),linear-gradient(0deg,#010509cc,transparent 59%)}
#impact-result-panel {padding:39px 42px 25px;gap:21px;animation:press-arrive .35s var(--ease-out)}
#impact-result-panel .panel-heading {min-height:54px;padding-bottom:12px;background:var(--stroke) bottom/100% 1px no-repeat}
#impact-result-panel [data-impact-narration] {margin-left:auto;color:#c3ccc5;max-width:550px;font:500 15px/23px var(--ui-title);letter-spacing:1.4px}
.impact-spread {display:grid;grid-template-columns:minmax(0,1fr) 424px;flex:1;gap:25px;min-height:0}
.impact-summary {padding:5px 16px 0 0;display:flex;flex-direction:column;min-height:0;justify-content:space-evenly}
.impact-summary .readout-section {margin:16px 0 1px}
.impact-score {display:flex;align-items:center;justify-content:space-between;font:600 20px/28px var(--ui-title);letter-spacing:1.8px}
.impact-score strong {font:500 33px/38px var(--ui-num);color:var(--rust);letter-spacing:.4px}
.impact-score span:only-child {color:var(--sea)}
.dmg-row {position:relative;padding:8px 0 9px}
.dmg-row .readout-note {margin:5px 0 0}
.dmg-numbers {display:grid;grid-template-columns:1fr 137px 93px;gap:16px;align-items:baseline;margin-bottom:9px}
.dmg-numbers span:first-child {font:600 17px/25px var(--ui-title);letter-spacing:1.8px}
.dmg-numbers span:nth-child(2) {color:var(--fog);text-align:right;font:500 16px/21px var(--ui-num)}
.dmg-numbers span:last-child {text-align:right;color:var(--fog);font-size:12px}
.dmg-numbers i {margin-inline:9px;font-style:normal;color:var(--dim)}
.dmg-numbers b {font:500 18px/22px var(--ui-num);color:var(--ivory);margin-left:5px}
.dmg-numbers span:last-child b,.dmg-row.damaged .dmg-numbers span:first-child,.impact-contents .warn {color:var(--rust)}
.dmg-removed,.dmg-resolved {position:absolute;inset:0 auto 0 0;background:var(--rust)}
.dmg-resolved {background:var(--sea);transform-origin:left;animation:meter-in .52s .18s var(--ease-out) both}
@keyframes meter-in {from{scale:0 1}to{scale:1}}
.impact-leaf {background:url('/assets/print/folio.webp') center/100% 100% no-repeat;min-height:0;margin:-9px -5px -5px 0;
  padding:31px 35px 26px 49px;text-shadow:none;filter:drop-shadow(-7px 9px 14px #01050880);
  animation:press-folio .45s .1s var(--ease-out) both}
.impact-leaf>.scroll-area {height:100%;padding-right:5px}
.impact-contents {color:#d8dcd3;padding:3px 0 10px;overflow-wrap:anywhere}
.impact-contents .station-print {height:178px;max-width:100%;display:block;margin:1px auto 23px}
.impact-contents h3 {
  margin:13px 0 7px;padding:10px 0 0;background:var(--stroke) top/100% 1px no-repeat;
  color:#dbded5;font:600 17px/26px var(--ui-title);letter-spacing:1.7px
}
.impact-contents h3:first-child {padding:0;margin-top:0;background:none}
.impact-contents .readout-copy {margin:5px 0}
.impact-offering {display:flex;align-items:center;gap:12px;margin:11px 0}
.impact-offering>div {flex:1;min-width:0}
.impact-offering img {flex-shrink:0}
.impact-line {display:flex;align-items:baseline;justify-content:space-between;gap:11px;color:#c6d0ca;font:500 13px/22px var(--ui-font);margin:4px 0}
.impact-line>:first-child {flex-shrink:0;max-width:47%}
.impact-line>:last-child {text-align:right}
.impact-offering .impact-line>:first-child {max-width:none;flex:1}
.impact-offering .impact-line>b {white-space:nowrap}
.impact-offering .gear-seal {margin-left:8px}
.impact-line b {font:600 14px/22px var(--ui-font);color:#dde1d7}
.impact-contents .help,.impact-unlock,.healed {color:#a7cfc5}
.impact-unlock {font:600 15px/22px var(--ui-title);margin-bottom:4px}
.healed {font:500 23px/30px var(--ui-num);margin-bottom:7px}
`;
