/** Two stations sit on the right edge, leaving the real brasswork in view. */
export const stationStyles = `
:is(#growth-backdrop,#defense-backdrop).core-allocation-backdrop {
  background:linear-gradient(90deg,transparent 13%,#0510144f 24%,#061013de 35%,#091415f3 59%,#081012f9),
    radial-gradient(ellipse at var(--core-x,168px) var(--core-y,333px),transparent 22%,#03080b80 85%);
}
.game-panel:is(#growth-panel,#defense-panel) {
  inset:39px 39px 29px 328px;animation:press-arrive .28s var(--ease-out);
}
.game-panel:is(#growth-panel,#defense-panel):not(.world-interaction) {inset-inline:160px}
:is(#growth-panel,#defense-panel) .panel-heading {
  padding:0 1px 13px;gap:26px;background:var(--stroke) left bottom/100% 1px no-repeat
}
:is(#growth-panel,#defense-panel) .decision-layout {margin-top:19px}
:is(#growth-panel,#defense-panel) .decision-aside {
  padding:0 5px 5px 24px;background:linear-gradient(transparent,#83979555 15%,#90a39f55 80%,transparent) 0 0/1px 100% no-repeat
}
:is(#growth-panel,#defense-panel) .key-hint-bar {
  margin-top:16px;padding-top:17px;min-height:56px;background:var(--stroke) top left/100% 1px no-repeat;
}
#dom-ui-root :is(#growth-panel,#defense-panel) .key-hint-bar .paper-tab {margin-left:0;color:var(--ink);min-width:135px}
#dom-ui-root :is(#growth-panel,#defense-panel) .paper-tab:disabled {
 color:var(--dim);padding-left:0;min-width:0;cursor:default;translate:0;
}
#dom-ui-root #growth-panel .crt-tabs {gap:25px}
#dom-ui-root #growth-panel .crt-tab {font-size:25px;letter-spacing:4px;min-height:46px}
#dom-ui-root #growth-panel .crt-tab.tab-selected {font-size:29px}
#growth-panel .growth-route-line {flex:none;display:flex;align-items:center;gap:14px;min-height:25px;margin:17px 0 0}
#growth-panel .growth-cuts {display:flex;align-items:center;gap:5px;flex:1;max-width:183px}
.growth-cuts i {background:var(--dim);height:7px;width:2px;opacity:.56;transform:skew(-13deg)}
.growth-cuts i:nth-child(5n+1) {height:13px}
.growth-cuts i.complete {opacity:1;background:var(--sea);height:13px}
.growth-cuts i.next {opacity:1;background:var(--rust);height:16px}
#growth-panel [data-growth-feedback] {margin-left:auto;font:600 14px/20px var(--ui-title);color:var(--sea)}
#growth-panel .decision-layout,.healing-content {grid-template-columns:218px 1fr;gap:18px}
#growth-panel .decision-main {display:flex;flex-direction:column}
#growth-panel .decision-main>* {flex:none}
#growth-panel .decision-main>.station-print {width:98%;margin:auto 0;opacity:.78;--figure-ink:#b4a58a}
#growth-panel .decision-main>.readout-section {font:500 13px/21px var(--ui-font);color:var(--fog);margin:3px 0 10px;letter-spacing:1px}
#growth-panel .upgrade-card+.readout-section {margin-top:22px}
#growth-panel .upgrade-card {
  position:relative;display:flex;align-items:center;gap:7px;padding:9px 2px 11px 17px;cursor:pointer;
  color:var(--fog);transition:color .18s;
}
#growth-panel .card-body {display:flex;flex-direction:column;gap:4px;flex:1;min-width:0}
#growth-panel .card-name {font:600 16px/24px var(--ui-title);letter-spacing:1.4px;transition:translate .22s var(--ease-out)}
#growth-panel .growth-card-meta {display:flex;align-items:center;gap:10px;font-size:12px;line-height:18px}
#growth-panel .card-cost {color:var(--ivory);font:500 17px var(--ui-num)}
#growth-panel .card-cost .readout-label {font-size:11px}
#growth-panel .upgrade-card.card-maxed .card-body {display:flex;flex-direction:row;align-items:center;justify-content:space-between}
#growth-panel .card-selected,#defense-panel .item-tile.tile-selected {
  color:var(--ivory);background:linear-gradient(90deg,#7eaca81c,transparent 95%)
}
#growth-panel .card-selected .card-name {translate:2px 0}
#growth-panel .card-selected::before,#defense-panel .tile-selected::before {
  content:"";position:absolute;left:0;top:calc(50% - 6px);width:11px;height:12px;
  background:#b76b55;clip-path:polygon(0 0,94% 6%,71% 49%,100% 98%,0 100%);animation:press-select .2s var(--ease-out)
}
.growth-category {font:500 12px/21px var(--ui-font);color:var(--sea);letter-spacing:2px;margin:3px 0 5px}
.growth-name {font:600 25px/36px var(--ui-title);letter-spacing:2px}
#growth-panel .decision-aside .growth-name {animation:press-arrive .24s var(--ease-out)}
.growth-level-line,.growth-effect-total {display:flex;align-items:baseline;justify-content:space-between;gap:12px;color:var(--fog)}
.growth-level-line {margin:7px 0 18px;font-size:12px}
.growth-level {color:#c0cec9;letter-spacing:.4px}
.growth-effect {padding:13px 0 0;background:var(--stroke) top left/100% 1px no-repeat}
.growth-gain {color:var(--sea);font:600 16px/27px var(--ui-title);letter-spacing:1px;margin:0 0 10px}
.growth-gain strong {font:500 23px/27px var(--ui-num)}
.growth-term {white-space:nowrap}
.growth-after {font:600 15px/22px var(--ui-font);color:var(--sea)}
.growth-before {color:var(--dim)}
.growth-mechanic-note {margin:7px 0 12px}
.growth-flavor {color:#bfc3b7;font:500 14px/22px var(--ui-title);letter-spacing:.7px;margin:10px 0}
.growth-payment,.growth-consequences {margin:15px 0 7px;padding-top:11px;background:var(--stroke) top left/100% 1px no-repeat}
.growth-payment .growth-cost strong {font:500 21px var(--ui-num)}
.growth-condition {margin-top:11px;font-size:13px}
.growth-condition span {margin-right:12px}
.growth-state-ready {color:var(--sea)}
.growth-state-locked,.growth-state-shortfall {color:var(--rust)}
#growth-panel .decision-aside:has(.growth-consequences) :is(.growth-payment,.growth-consequences) {margin-top:8px;padding-top:6px}
#growth-panel .decision-aside:has(.growth-consequences) :is(.stat-row,.growth-effect) {padding:2px 0}
#growth-panel .decision-aside:has(.growth-consequences) :is(.growth-level-line,.growth-gain,.readout-section) {margin-bottom:4px}
.healing-content {flex:1;min-height:0;display:grid;grid-template-rows:minmax(0,1fr);margin-top:16px;animation:press-arrive .28s var(--ease-out)}
.healing-face {display:flex;flex-direction:column;min-height:0;padding-right:10px;overflow-y:auto;scrollbar-width:thin}
.healing-face .station-print {margin:2px auto 10px;height:105px;max-width:100%;flex:none}
.healing-sources {overflow-y:auto;min-height:78px;scrollbar-width:thin}
.healing-source {display:grid;grid-template-columns:1fr auto;gap:4px;padding:5px 2px;font:500 14px/19px var(--ui-font)}
.healing-source i {grid-column:span 2;height:3px;background:linear-gradient(90deg,var(--sea) var(--share),#b5d6c729 var(--share))}
.healing-source b {font:500 14px/20px var(--ui-num);color:var(--sea)}
.healing-content .healing-cost {border-left:2px solid #c67c61;padding-left:10px;margin:8px 0;color:#e4b29b;font:14px/21px var(--ui-font)}
.healing-content .stat-row {font:500 14px/21px var(--ui-font);padding:4px 0}
.healing-content .stat-row span:last-child {color:var(--sea);font-variant-numeric:tabular-nums;white-space:nowrap}
#growth-panel .healing-content .readout-note {font:13px/20px var(--ui-font);margin:6px 0 9px}
.healing-change {font:500 21px/29px var(--ui-num);display:flex;gap:10px;align-items:center;margin-bottom:5px}
.healing-change strong {font:500 26px var(--ui-num);color:var(--sea)}
.healing-content .separator {margin:12px 0}
[data-healing-reason] {margin:9px 0;letter-spacing:.4px;font:500 14px/21px var(--ui-title)}
#defense-panel .decision-layout {grid-template-columns:285px 1fr;gap:19px}
#defense-panel .decision-main {display:flex;flex-direction:column;min-height:0}
#defense-panel .decision-main>.readout-section {
  color:var(--fog);font:500 14px/24px var(--ui-font);letter-spacing:1.2px
}
#defense-panel .readout-section small {margin-left:8px;font:500 15px/22px var(--ui-num)}
#defense-panel .slot-grid {
  flex:none;display:flex;gap:2px;padding-bottom:12px;margin:8px 0 15px;
  background:var(--stroke) left bottom/100% 1px no-repeat
}
#defense-panel .slot-cell {display:flex;flex-direction:column;align-items:center;gap:5px;width:76px;min-width:0;
  text-align:center;padding:0;word-break:break-word}
#defense-panel .slot-grid:not(:has(.slot-cell:nth-child(3))) .slot-cell {width:118px}
#defense-panel .slot-name {display:block;font:600 13px/18px var(--ui-title);letter-spacing:.6px;max-width:100%}
#defense-panel :is(.slot-info,.offering-quality){font:500 12px/17px var(--ui-font);color:var(--fog);letter-spacing:.6px}
#defense-panel .offer-art {width:63px;aspect-ratio:1/1;position:relative;display:grid;place-items:center;color:#7f9993}
#defense-panel .offer-seal {position:absolute;width:100%;height:100%;transition:rotate .22s var(--ease-out)}
#defense-panel img {object-fit:contain;pointer-events:none;filter:drop-shadow(1px 3px 2px #000a);transition:scale .25s var(--ease-out)}
#defense-panel .open-seal {background:url('/assets/print/circle.svg') center/cover no-repeat;opacity:.48}
#defense-panel .open-seal b {font:500 19px/24px Georgia,serif;color:var(--ivory)}
#defense-panel .slot-selected .offer-art {color:var(--rust);opacity:1}
#defense-panel .slot-selected .slot-info {color:var(--ivory)}
#defense-panel :is(.slot-selected,.tile-selected) img {scale:1.1}
#defense-panel .tile-grid {flex:1}
#defense-panel .item-tile {
  position:relative;display:flex;align-items:center;gap:13px;min-height:60px;padding:5px 10px 5px 17px;
  width:100%;text-align:left;
}
#defense-panel .offering-copy {display:flex;flex-direction:column;gap:4px}
#defense-panel .offering-name {font:600 16px/21px var(--ui-title);letter-spacing:1.1px}
#defense-panel .item-tile .slot-info {margin-left:auto;white-space:nowrap}
#defense-panel .tile-disabled:not(.tile-selected) {color:var(--dim)}
#defense-panel .readout-empty {margin-top:20px;color:var(--ivory);font:500 16px/25px var(--ui-title);letter-spacing:1px}
#defense-panel .readout-empty p {margin-top:9px}
#defense-inspect-dock .station-print {margin:6px 0 17px;--figure-ink:#c18971}
#defense-inspect-dock .readout-section {margin:11px 0}
#defense-inspect-dock p {margin:9px 0}
#defense-inspect-dock .offer-art {
  width:133px;margin:1px auto 14px;animation:press-arrive .2s var(--ease-out);
  background:radial-gradient(ellipse,#618b802a,transparent 67%);
}
#defense-inspect-dock .offer-art+.readout-section {font:600 21px/27px var(--ui-title);letter-spacing:1px}
#defense-panel [role=alert] {color:var(--rust);margin-top:9px}
`;
