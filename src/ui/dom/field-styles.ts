/** Numbers and equipment share a baseline along the lower corners. No
 * backplates in the sight line. All positions are in logical canvas pixels. */
export const fieldStyles = `
#rift-hud, #rift-minimap, #loot-search-prompt, #loot-search-channel, #rift-extract-prompt {
  position:absolute;pointer-events:none;color:var(--ivory);text-shadow:var(--shadow);z-index:32;
}
#rift-hud {
  inset:0;overflow:hidden;font:500 13px/20px var(--ui-font);letter-spacing:.6px;
  background:linear-gradient(0deg,#020506aa,transparent 15%),
    radial-gradient(ellipse 320px 130px at 5% 95%,#020607ad,transparent),
    radial-gradient(ellipse 262px 116px at 97% 96%,#040709c9,transparent);
  --life:#d2d5cb;--pollution:#88b6b4;
}
#rift-hud.wounded {--life:#d1a296}
#rift-hud.critical {--life:#dc8370}
.overflow-veil,.overflow-grain,.overflow-jump,.injury,.chaos-threshold-overlay {
  position:absolute;inset:0;pointer-events:none;opacity:0
}
.overflow-veil {background:#080c0e8c}
.overflow-grain {background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.78' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Cpath fill='%23fff' filter='url(%23n)' d='M0 0h96v96H0z'/%3E%3C/svg%3E");mix-blend-mode:soft-light}
.pressure-overflow .overflow-jump {animation:pressure-jump ease-in-out infinite}
@keyframes pressure-jump {0%,76%,100%{opacity:0}80%{opacity:1}84%{opacity:.12}88%{opacity:.55}93%{opacity:0}}
.chaos-threshold-overlay {z-index:31;background:radial-gradient(ellipse at center,transparent 54%,#4f9f9040)}
.chaos-threshold-overlay[data-level="3"] {background:radial-gradient(ellipse at center,transparent 54%,#a3362c57)}
.injury {background:radial-gradient(ellipse at 49% 54%, transparent 57%,#60151542 80%,#7f2119c9)}
.injury-bearing {width:196px;height:21px;transform-origin:0 0;background:url('/assets/print/strike.svg') center/100% 100% no-repeat}
.strike-contact,.field-reticle,#loot-search-channel {position:absolute;left:50%;top:50%;translate:-50% -50%;filter:drop-shadow(0 1px 1px #000)}
.strike-contact {opacity:0;width:23px;height:23px;background:#e3e2d6;clip-path:polygon(0 0,24% 16%,50% 44%,82% 12%,100% 0,87% 19%,56% 50%,88% 81%,100% 100%,80% 87%,50% 56%,21% 84%,0 100%,13% 79%,44% 50%,14% 20%)}
.field-gear{position:absolute;inset:0;pointer-events:none;color:#ece8dc;text-shadow:0 2px 3px #000,0 0 5px #000a;font:600 13px/19px var(--ui-font);letter-spacing:.4px}
.field-gear>*{position:absolute;left:0;top:0}
.field-gear [hidden],.field-gear[hidden]{display:none!important}
.field-gear canvas{width:100%;height:100%}
.gear-signals{top:38px;left:21px;max-width:340px;display:grid;justify-items:start;gap:3px}
.gear-signals>div{padding:2px 22px 2px 10px;background:linear-gradient(90deg,#071417e0,#08191aa8 88%,transparent);border-left:1px solid #d49368;line-height:19px;color:#f4d0ad}
/* Keep feedback independent of symbol fonts. Looking up the first rare
   glyph in combat used to stall layout on the frame of contact. */
.gear-strike::before,.gear-response::before,.gear-enemy.wounded::before{
  content:"";display:inline-block;width:11px;height:11px;vertical-align:-.5px;margin-right:9px;background:currentColor;
  clip-path:polygon(50% 0,64% 36%,100% 50%,64% 64%,50% 100%,36% 64%,0 50%,36% 36%)
}
.gear-response[data-code="hurt"]::before{clip-path:polygon(0 14%,100% 14%,50% 94%)}
.gear-response[data-code="ground"]::before{clip-path:polygon(50% 6%,100% 86%,0 86%)}
.gear-response[data-code="fire"]::before,.gear-enemy.wounded::before{clip-path:polygon(50% 0,94% 50%,50% 100%,6% 50%)}
.gear-response[data-code="ward"]::before{clip-path:none;box-sizing:border-box;background:none;border:1.5px solid;transform:rotate(45deg) scale(.72)}
.gear-response[data-code="tool"]::before{clip-path:polygon(35% 0,65% 0,65% 35%,100% 35%,100% 65%,65% 65%,65% 100%,35% 100%,35% 65%,0 65%,0 35%,35% 35%)}
.gear-signals .gear-noise{color:#cfddd6;border-left-color:#91a5a1}
.gear-signals .gear-noise.loud{color:#f3ce9d;border-left-color:#e5ba7f}
.gear-signals .gear-response:is([data-code="ground"],[data-code="hurt"]){color:#ffb297;border-left-color:#e27957}
.gear-signals .gear-response:is([data-code="fire"],[data-code="ward"]){color:#a5efe2;border-left-color:#71caba}
.gear-change{font-size:12px}
.gear-aim,.gear-search,.gear-channel,.gear-embers,.gear-enemy{background:linear-gradient(90deg,transparent,#0a1619cd 16% 84%,transparent);white-space:nowrap;padding:4px 20px}
.gear-aim,.gear-search,.gear-channel{left:50%;translate:-50% 0;top:59%}
[data-hand-focus="attack"] .gear-aim{top:auto;bottom:12%;font-size:12px}
.gear-enemy{color:#b0ece0;font-size:12px}
.gear-enemy.wounded,.gear-aim.risk{color:#ffc09e}
.gear-embers{color:#f8d090;letter-spacing:1px;font-size:12px}
.gear-search{top:72%;color:#ddd7be}
.gear-channel{top:60%;padding:11px 42px 7px;text-align:center}
.gear-channel i,.gear-channel::before{position:absolute;left:12%;right:12%;top:4px;height:3px;background:#a3dac7;transform-origin:left}
.gear-channel::before{content:"";background:#aabcb65c}
#dom-ui-root:has(.gear-channel:not([hidden])) #loot-search-prompt{visibility:hidden}
#dom-ui-root:has([data-crystal][data-hand-focus]) #loot-search-prompt,
[data-hand-focus] :is(.gear-search,.field-help),
[data-hand-focus="inspect"] :is(.field-reticle,.gear-embers){visibility:hidden}
.field-reticle {height:5px;width:5px;border:1px solid #131e20;border-radius:50%;background:#d8dcd8}
.field-reticle::before {content:"";position:absolute;inset:-7px;background:
 linear-gradient(#d8dcd6 0 0) left center/3px 1px no-repeat,
 linear-gradient(#d8dcd6 0 0) right center/3px 1px no-repeat,
 linear-gradient(#d8dcd6 0 0) center bottom/1px 3px no-repeat}
#dom-ui-root:has(#loot-search-channel:not([hidden])) .field-reticle::before {display:none}
#rift-hud-status-stack {position:absolute;bottom:23px;left:34px;width:max-content;max-width:288px}
#rift-hud-status,#rift-hud-chaos {width:182px}
.rift-readout-header {display:flex;align-items:baseline;gap:9px;white-space:nowrap}
.rift-hud-state {font:500 12px/20px var(--ui-font);color:#b1cac6}
.rift-hud-value,.field-value,.rift-equipment-uses {margin-left:auto;font:500 16px/1.2 var(--ui-num);letter-spacing:.25px;font-variant-numeric:tabular-nums}
.rift-hud-value small,.rift-equipment-uses small,.hud-entry-weight span+span {color:#b0bab8;font-size:12px;font-weight:400}
#rift-hud-status .rift-hud-value {color:var(--life);font-size:19px}
#rift-hud-status .rift-hud-state {color:#e39886}
#rift-hud-chaos .rift-hud-value {color:#b0c9c7}
.pressure-max #rift-hud-chaos .rift-hud-state {font-weight:600}
.pressure-overflow #rift-hud-chaos .rift-hud-state {color:var(--rust)}
.field-gauge {
  position:relative;height:8px;margin:6px 0;isolation:isolate;background:#465050e8;
  border-inline:1px solid #95a39e99;box-shadow:0 1px 1px #000c,0 -1px 1px #0009;overflow:hidden;
}
.gauge-fill,.gauge-overflow {position:absolute;height:100%;left:0;background:var(--life);transition:width .16s var(--ease-out)}
.field-gauge::after {
  content:"";position:absolute;inset:0;
  background:linear-gradient(90deg,transparent 49.6%,#0e191bc2 49.6% 50.4%,transparent 50.4%),
     repeating-linear-gradient(90deg,#0e191b 0 1px,transparent 1px 10%) 0 0/100% 45% no-repeat;
}
.gauge-fill::before {content:"";position:absolute;inset:0;opacity:.4;background:
 repeating-linear-gradient(164deg,#121e1d33 0 1px,transparent 1px 9px),
 repeating-linear-gradient(1deg,transparent 0 3px,#101a191a 3px 4px)}
#rift-hud-chaos .field-gauge {height:5px;margin:6px 0 5px}
#rift-hud-chaos .gauge-fill {background:var(--pollution)}
.legacy-gauge #rift-hud-chaos .field-gauge::after {background:linear-gradient(90deg,transparent 33%,#121c1d 33% 34%,transparent 34% 49.5%,#121c1d 49.5% 50%,transparent 50% 66%,#152825 66% 67%,transparent 67%)}
.gauge-overflow {background:#b3d5c8}
.critical #rift-hud-status .gauge-fill,.pressure-overflow .gauge-overflow {animation:gauge-beat 1.2s ease-in-out infinite}
@keyframes gauge-beat {50%{opacity:.68}}
.field-conditions {display:grid;gap:5px;margin-bottom:11px;color:var(--fog);letter-spacing:.3px;font-size:12px}
.field-senses {display:flex;justify-content:space-between;width:198px;white-space:nowrap}
#rift-hud-affinity:empty {display:none}
#rift-hud-affinity {font:500 12.5px/18px var(--ui-font);color:#a9d3c8;white-space:nowrap}
#rift-hud-affinity[data-relation=foreign] {color:#f1ab8d}
#rift-hud-effects:empty,.field-senses:not(:has(>div:not([hidden]))) {display:none}
.rift-sight-value {color:#d4dad3;font-family:var(--ui-num);font-variant-numeric:tabular-nums}
.rift-sight-value,.rift-assimilation-value.field-value {font-size:12.5px;font-weight:500}
#rift-hud-effects {display:flex;flex-direction:column;gap:2px}
.device-effect {display:flex;align-items:baseline;gap:8px;color:#b6cec9;line-height:17px}
.device-effect-time {white-space:nowrap;font-family:var(--ui-num)}
.field-pack {position:absolute;bottom:21px;right:34px;display:grid;justify-items:end;row-gap:8px}
#rift-hud-resource-stack,#rift-hud-kindling {display:flex;gap:15px;align-items:center;white-space:nowrap}
#rift-hud-burden {padding:4px 0}
#rift-hud-resource-stack img {width:21px;filter:drop-shadow(0 1px 2px #000c)}
#rift-hud-kindling {gap:6px}
#rift-hud-tools {display:flex;flex-wrap:wrap;align-items:end;justify-content:flex-end;gap:5px 17px;max-width:305px}
#rift-hud-tools:empty {display:none}
.rift-equipment-row {position:relative;display:grid;grid-template-columns:auto auto;place-items:center;column-gap:5px;line-height:16px;animation:press-arrive .23s ease-out}
.rift-equipment-row img {width:36px;height:36px;object-fit:contain;grid-row:1 / 3;filter:drop-shadow(1px 2px 2px #0009)}
.rift-equipment-key {font:600 12px/16px var(--ui-num)}
.rift-equipment-row .rift-equipment-uses {margin:0;font:500 13px/17px var(--ui-num);white-space:nowrap}
.rift-equipment-row.is-breach{column-gap:2px;row-gap:0}
.rift-equipment-row.is-breach img{width:29px;height:31px}
.rift-equipment-row.is-breach .rift-equipment-uses{color:#f3b59c;font-size:11px;letter-spacing:0}
.rift-equipment-row.is-breach .rift-equipment-key{font:600 12px/16px var(--ui-title)}
#rift-hud-tools:has(.is-breach){max-width:415px;column-gap:11px}
.rift-equipment-row.spent {color:#cf9c8d}
.rift-equipment-row.spent img {opacity:.55;filter:saturate(.45)}
.rift-equipment-row:not([data-slot-id=weapon],.text-only) .rift-equipment-name,
.rift-equipment-row[data-slot-id=weapon] .rift-equipment-key {display:none}
.rift-equipment-row[data-slot-id=weapon] {width:100%;display:flex;justify-content:flex-end;gap:12px}
.rift-weapon-icon {display:grid;position:relative;flex:none}
.rift-weapon-icon .gear-mark {position:absolute;top:-5px;left:-6px}
.rift-equipment-row[data-slot-id=weapon] .rift-equipment-name {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rift-equipment-row[data-slot-id=weapon] .rift-equipment-uses {font-size:16px}
.rift-equipment-row.wear .rift-equipment-uses {color:var(--rust)}
.rift-tool-row,.rift-equipment-row.text-only {display:flex;gap:7px;align-items:center;font-size:12px}
#rift-minimap {
  top:19px;right:24px;width:104px;line-height:1.3;filter:drop-shadow(0 2px 3px #0008);
  background:radial-gradient(closest-side,#0c1418e3 56%,#070c0fc7 93%,transparent) top /104px 104px no-repeat;
}
#rift-minimap::after {content:"";position:absolute;inset:0 0 auto;height:104px;background:url('/assets/print/compass.svg') center/100% no-repeat}
#rift-minimap canvas {display:block;width:83px;height:83px;clip-path:circle(50%);margin:10.5px auto}
.rift-minimap-legend {text-align:center;letter-spacing:1.5px;color:#bdc9c6;font:500 12px/18px var(--ui-font)}
#loot-search-prompt,#rift-extract-prompt {left:50%;translate:-50% 0;bottom:104px;text-align:center;white-space:nowrap;animation:press-arrive .24s var(--ease-out);filter:drop-shadow(0 2px 3px #030708b3)}
#loot-search-prompt img {width:38px;height:38px;object-fit:contain;margin-block:-7px}
#loot-search-prompt img[hidden] {display:none}
#loot-search-prompt:has(img:not([hidden])) .prompt-source {background:linear-gradient(90deg,transparent,#0a1619ce 12% 88%,transparent);padding-inline:36px}
#loot-search-prompt .prompt-source:not(:empty) {margin-top:8px;font:500 12px/19px var(--ui-font);letter-spacing:.6px}
/* Keep E and the item in view. Repeat its details only once the matching
   ground notice has gone. A different nearby item keeps its own details. */
#dom-ui-root:has(.toast-inline[data-channel=gear-ground]) #loot-search-prompt[data-announced] .prompt-source {visibility:hidden}
/* The strike and its drop arrive in the same frame. Reserve x=21…361 for
   combat feedback and the area from 832 onwards for the compass. */
#toast-inline-queue .toast-inline:is([data-channel=gear-ground],[data-channel=field-loot]) {
  left:116px;box-sizing:border-box;max-width:438px;padding-inline:24px;text-wrap:balance;
}
.toast-inline .gear-mark {margin-right:7px}
.toast-inline>small {display:block;color:var(--fog);font:500 13px/21px var(--ui-font);letter-spacing:.5px}
@media (prefers-reduced-motion:no-preference) {
  .toast-inline:has(.gear-mark) {animation-name:gear-note}
  @keyframes gear-note {0%{opacity:0}3%,78%{opacity:1}100%{opacity:0}}
  .toast-inline .gear-mark path {transform-origin:50% 95%;transform-box:fill-box}
  .toast-inline .gear-mark[data-rank="3"] path {animation:gear-tighten .3s ease-out}
  .toast-inline .gear-mark[data-rank="4"] path {animation:gear-fold .3s ease-out}
  @keyframes gear-tighten {
    0%,12% {transform:scaleX(1.4)}
    75% {transform:scaleX(.91)}
    100% {transform:none}
  }
  @keyframes gear-fold {
    0%,12% {d:path("M0 29 1 17 1 6 7 0 7 14 15 10 18 0 24 7 21 11 31 2 31 13 25 18 32 15 27 25 15 29 8 26 Z M7 20 17 26 27 17 17 15 Z")}
    80% {d:path("M3 26 7 17 7 11 13 6 11 17 15 11 18 4 20 9 18 14 27 7 26 13 21 18 29 16 24 24 15 26 10 24 Z M12 21 17 22 22 19 17 19 Z")}
  }
}
#loot-search-channel {width:50px;height:50px}
#loot-search-kindling {position:absolute;right:34px;bottom:28px;text-shadow:var(--shadow)}
#rift-encounter-log {position:absolute;left:50%;translate:-50% 0;bottom:98px;width:480px;text-align:center;pointer-events:none;
  font:600 15px/24px var(--ui-title);letter-spacing:1px;color:#d1d7d1;text-shadow:var(--shadow);z-index:28}
.encounter-node+.encounter-node {margin-left:.5em}
.encounter-mark {color:var(--sea)}
.titan-call:not([hidden]) {position:absolute;top:22px;left:50%;translate:-50% 0;display:flex;align-items:center;gap:18px;white-space:nowrap;
  font:500 13px/22px var(--ui-font);letter-spacing:.8px;color:#ffe8d0;text-shadow:var(--shadow);padding:9px 40px;
  background:linear-gradient(90deg,transparent,#160d0bd1 18% 82%,transparent)}
.titan-call strong {font:600 17px/22px var(--ui-title);letter-spacing:3px;color:#ffb69b}
.titan-call i {position:absolute;bottom:1px;height:2px;left:13%;width:74%;background:linear-gradient(90deg,transparent,#ff885e 15%,#fff4d6 50%,#ff885e 85%,transparent)}
.titan-call[data-risk=intro] i {display:none}
.titan-call[data-risk=safe] strong,.titan-call[data-risk=intro] strong {color:#b6e7dd}
.titan-call[data-risk=safe] i {filter:hue-rotate(145deg)}
.field-help:not(:empty) {position:absolute;top:6px;left:50%;translate:-50% 0;color:#c6cfcc;text-shadow:var(--shadow);white-space:nowrap;
  letter-spacing:.7px;font:500 12px/20px var(--ui-font);padding:5px 36px;background:linear-gradient(90deg,transparent,#060c105c 14% 86%,transparent);animation:press-arrive .4s both}
[data-crystal-affliction] {position:absolute;top:105px;left:30px;color:#d99d8c;text-shadow:var(--shadow);font:500 12px/19px var(--ui-font);
  padding:7px 37px 8px 0;background:linear-gradient(90deg,#0b111591,transparent);animation:press-select .26s both}
[data-crystal-affliction] strong {font:600 16px/24px var(--ui-title);letter-spacing:1.1px}
.exposure-rate {color:var(--ivory)}
.exposure-beat {height:2px;transform-origin:left;background:linear-gradient(90deg,var(--rust),var(--source));margin-top:6px;max-width:197px}
#dom-ui-root:has(#toast-inline-queue .toast-inline) .field-help,
#dom-ui-root:has(#loot-search-prompt:not([hidden])) #rift-encounter-log {visibility:hidden}
#dom-ui-root:has(.game-panel,.inventory-wrap) :is(#rift-hud,#rift-minimap,#rift-hud-assimilation,#rift-detection-rim,#rift-encounter-log,
   .titan-call,.field-help,.field-reticle,[data-crystal-affliction],#loot-search-prompt,#loot-search-channel,#rift-extract-prompt,#loot-search-kindling) {display:none}
`;
