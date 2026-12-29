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
.healing-face {display:flex;flex-direction:column;min-height:0;padding-right:8px;overflow-y:auto;scrollbar-width:thin}
.healing-face>* {flex:none}
#growth-panel .healing-total {display:flex;justify-content:space-between;align-items:baseline;letter-spacing:2px;font:600 18px/30px var(--ui-title);padding:7px 0 11px;background:var(--stroke) bottom left/100% 1px no-repeat}
.healing-total strong {color:var(--sea);font:500 25px/32px var(--ui-num);letter-spacing:0}
#growth-panel .healing-face .growth-category {font:500 13px/22px var(--ui-font);letter-spacing:2px;margin:16px 0 5px;color:var(--fog)}
#growth-panel .healing-face .healing-choice {
  width:100%;font:500 16px/25px var(--ui-title);letter-spacing:.8px;justify-content:space-between;
  text-align:left;gap:3px;padding:10px 0 10px 16px;border-bottom:1px solid #9db7af21
}
#growth-panel .healing-choice:hover {color:var(--ivory)}
#dom-ui-root #growth-panel .healing-choice:focus-visible {outline:none;box-shadow:inset 0 -1px 0 var(--sea)}
#growth-panel .healing-choice small {color:var(--sea);font:600 12px/18px var(--ui-font);margin-left:7px}
.healing-points {color:var(--ivory);font:500 16px/20px var(--ui-num);letter-spacing:0}
#growth-panel .healing-face [data-healing-action=broad] {margin-top:11px;border-top:1px solid var(--line)}
.healing-scope {font:500 12px/18px var(--ui-font);letter-spacing:0}
.healing-route {margin-top:auto;padding-top:14px;font:500 14px/22px var(--ui-title);letter-spacing:1px;color:var(--sea)}
.healing-face p {margin:18px 5px 0 0;font:500 13px/22px var(--ui-font);color:#a2b6b0;letter-spacing:.4px}
#growth-panel .healing-content .decision-aside {display:block;padding-bottom:0}
.healing-preview {--tint:#a6d7c8;display:flex;min-height:100%;flex-direction:column;align-items:center;padding-top:20px}
.healing-preview h3 {display:flex;gap:12px;align-items:center;color:var(--ivory);font:600 25px/34px var(--ui-title);letter-spacing:3px;margin:0}
.healing-gauge {display:block;width:266px;margin:22px 0 11px;overflow:visible;color:#c8af89}
.healing-change {display:flex;align-items:baseline;gap:14px;font:500 25px/37px var(--ui-num);font-variant-numeric:tabular-nums;color:#b3beb7}
.healing-change i {align-self:center;font:400 20px var(--ui-font);color:#a3b0ab}
.healing-change strong {font:500 38px/47px var(--ui-num);color:var(--tint)}
.healing-outcome {text-align:center;padding-top:18px;animation:press-arrive .23s var(--ease-out)}
.healing-outcome p {font:500 15px/27px var(--ui-font);color:#d5dfd8;margin:0}
.healing-outcome p[data-healing-reason],.healing-outcome p.healing-cost {color:#ecac94;margin-top:8px}
.healing-effects h4 {margin:11px 0 4px;padding:6px 0 0;background:var(--hair) top/100% 1px no-repeat;
  color:var(--ivory);font:600 16px/24px var(--ui-title);letter-spacing:1px}
.healing-effects h4:first-child {margin-top:0;padding-top:0;background:none}
.healing-effects .stat-row {font:500 13px/20px var(--ui-font);padding:1px 0;gap:5px}
.healing-effects .stat-row span:last-child {color:var(--sea);font:500 14px/20px var(--ui-num);font-variant-numeric:tabular-nums;white-space:nowrap}
.healing-effects p {font:500 13px/19px var(--ui-font);color:var(--fog);margin:7px 0 0}
.healing-effects p.healing-cost,.healing-effects p[data-healing-reason] {color:#ecac94}
#growth-panel:has(.healing-content) .key-hint-bar {gap:18px;margin-top:58px}
#dom-ui-root #growth-panel .key-hint-bar .healing-price {
  position:absolute;left:0;right:0;bottom:100%;height:50px;display:flex;align-items:center;gap:22px;
  cursor:default;pointer-events:none;color:#c2cdc8;letter-spacing:.4px;font:500 14px/22px var(--ui-font)
}
.healing-price span:first-child {color:var(--fog);font-size:13px;letter-spacing:1.5px}
.healing-price strong {color:#e7d3ab;font:600 16px/24px var(--ui-title);letter-spacing:1px}
.healing-price[data-action=broad] strong {color:#f1ab92}
.healing-price span+span {border-left:1px solid #9db7af55;padding-left:22px}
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
#defense-panel .slot-name {display:block;font:600 13px/18px var(--ui-title);letter-spacing:.3px;max-width:100%;text-wrap:balance}
#defense-panel .slot-grid:has(.slot-cell:nth-child(3)) .slot-name {max-width:94%;font-size:12px;letter-spacing:0}
#defense-panel :is(.slot-info,.offering-quality){font:500 12px/17px var(--ui-font);color:var(--fog);letter-spacing:.6px}
#defense-panel .slot-cell .slot-info {letter-spacing:0;white-space:nowrap;margin-top:auto}
#defense-panel .open-seal + .slot-info {margin-top:0}
#defense-panel .offering-icon {position:relative;display:grid;place-items:center;flex:none}
#defense-panel .offering-icon .gear-mark {position:absolute;top:-5px;left:-7px;width:18px;height:18px}
#defense-panel .offer-art .gear-mark {position:absolute;top:-3px;left:-3px}
#defense-panel :is(.slot-cell,.item-tile):focus-visible {outline-offset:-1px}
#defense-panel :is(.slot-cell,.item-tile)[aria-pressed=false]:focus-visible {outline:none}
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
#defense-inspect-dock .offering-head {display:flex;align-items:center;gap:11px;margin-top:3px}
#defense-inspect-dock .offering-head .offer-art {flex:none;width:67px;margin:0}
#defense-inspect-dock .offering-head img {width:49px;height:49px}
#defense-inspect-dock .offering-head h3 {font:600 19px/24px var(--ui-title);letter-spacing:.6px;margin:0}
#defense-inspect-dock .offering-count {display:flex;align-items:center;gap:10px;margin-top:7px;
  font:500 13px/20px var(--ui-font);color:var(--fog)}
#defense-inspect-dock .offering-cost {font:500 13px/19px var(--ui-font);margin:7px 0;color:#e9aa95}
#defense-inspect-dock .gear-offer {min-height:72px}
#defense-inspect-dock .offering-head ~ .readout-copy {font:500 14px/22px var(--ui-title)}
#defense-inspect-dock .direct-locked {background:var(--stroke) top/100% 1px no-repeat;padding:8px 0 0}
#defense-panel [role=alert] {color:var(--rust);margin-top:9px}
`;
