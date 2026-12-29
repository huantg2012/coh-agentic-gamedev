/** The keeper is live. Only the bound, empty linen cover is preprinted.
 * The right page follows the 828 × 1025 plate from the approved study. */
export const outfitStyles = `
#dom-ui-root:has([data-prepare-view="equipment"]) .inventory-prepare-veil {display:none}
#dom-ui-root:has([data-prepare-view="equipment"]) .inventory-prepare-backdrop {
  backdrop-filter:blur(4px) saturate(.58);
  background:linear-gradient(90deg,#040b0df5,#060c0eaf 24%,#0d1315a6 44%,#0e1314ee 76%),
    linear-gradient(0deg,#02080af5 3%,transparent 39%,transparent 76%,#060a0bca),
    radial-gradient(ellipse 282px 268px at 32% 43%,#a9bebb29,#07141836);
}
.fit-room,.fit-body {position:absolute;inset:0;pointer-events:none}
.fit-room {animation:press-arrive .36s var(--ease-out);font-family:var(--ui-title);text-shadow:var(--shadow)}
.fit-body {width:483px;height:572px}
.fit-body::before {content:"";position:absolute;left:59px;top:501px;width:380px;height:72px;background:radial-gradient(ellipse at center,#000e 0%,transparent 68%)}
.fit-display {position:absolute;left:69px;width:350px;height:520px;top:43px;pointer-events:auto;isolation:isolate;
  mask-image:linear-gradient(transparent,#000 5%,#000 94%,transparent),linear-gradient(90deg,transparent 3%,black 14%,black 92%,transparent);mask-composite:intersect}
.fit-display canvas {width:100%;height:100%;display:block;cursor:grab;touch-action:none;filter:drop-shadow(5px 4px 6px #030507c7)}
.fit-display canvas:active {cursor:grabbing}
.fit-display:not([data-ready])::before {content:"正在准备行装";position:absolute;inset:47% 0 auto;text-align:center;letter-spacing:2px;color:var(--fog)}
.fit-display[data-unavailable]::before {content:"暂时无法预览模型";color:var(--rust)}
.fit-body:has([data-unavailable]) > :is(.fit-knobs,svg) {display:none}
.fit-body>svg {position:absolute;inset:0;width:480px;height:566px;filter:drop-shadow(0 1px 1px #0009);opacity:.86}
.fit-knobs {position:absolute;left:99px;top:550px;display:flex;align-items:center;justify-content:center;gap:22px;width:290px}
.fit-knobs button,.fit-sockets button,.fit-actions button,.fit-grid button {pointer-events:auto;cursor:pointer;text-shadow:inherit}
#inventory-panel .fit-knobs button {padding:5px;font:500 13px/19px var(--ui-font);letter-spacing:1px;display:flex;align-items:baseline;gap:8px}
#inventory-panel .fit-knobs button:hover {color:#f0f2ed}
#inventory-panel .fit-knobs .fit-turn {color:var(--fog)}
.fit-sockets {position:absolute;inset:0}
#inventory-panel.is-prepare button.fit-slot {height:51px;display:flex;align-items:center;gap:8px;position:absolute;left:27px;transition:color .2s;color:#b5bfbd;letter-spacing:1.4px;font:500 14px/20px var(--ui-title);white-space:nowrap}
#inventory-panel.is-prepare button.fit-slot.fit-right{left:auto;right:11px;flex-direction:column;gap:0;width:59px;height:65px;font-size:12.5px}
#inventory-panel .fit-right kbd{position:absolute;top:1px;right:1px;line-height:14px;font-size:11px}
#inventory-panel .fit-slot.fit-link .fit-label{text-decoration:underline;text-underline-offset:5px;text-decoration-color:var(--sea)}
#inventory-panel.is-prepare button.fit-slot.fit-right::before,#inventory-panel.is-prepare button.fit-slot.fit-right::after{left:auto;right:-9px;width:13px;scale:-1 1}
#inventory-panel .fit-slot:is(.is-filled,[aria-pressed=true]) {font-weight:600;color:#d4d9d3}
#inventory-panel .fit-slot[aria-pressed=true] {color:#eef0e8}
.fit-slot[aria-pressed=true]::before,.fit-slot[aria-pressed=true]::after {
  content:"";position:absolute;left:-38px;top:17px;width:30px;height:17px;
  clip-path:polygon(0 0,100% 2%,82% 50%,100% 100%,0 99%);
  background:repeating-linear-gradient(96deg,#a74e3c 1px,#924534 2px);animation:press-select .28s var(--ease-out);
}
.fit-slot[aria-pressed=true]::after {top:19px;height:11px;background:none;border-block:1px dashed #deb49a6b}
.fit-slot .fit-mount {position:relative;width:41px;height:42px;display:grid;place-items:center;transition:translate .2s}
.fit-slot:hover .fit-mount {translate:0 -2px}
.fit-slot .fit-image {width:41px;height:42px}
.fit-room .fit-image {object-fit:contain;user-select:none;pointer-events:none;filter:drop-shadow(1px 2px 3px #0008)}
.fit-mount svg:not(.gear-mark),.fit-empty svg,.fit-choice svg:not(.gear-mark) {width:28px;height:30px;stroke:#a39c88;stroke-width:1.5;fill:none}
.fit-mount .gear-mark {position:absolute;top:-1px;left:-6px;width:18px;height:18px}
.fit-choice .gear-mark {position:absolute;top:2px;left:1px;width:23px;height:23px}
.fit-tether {display:grid;place-items:center}
.fit-tether svg,.fit-tether b {grid-area:1/1}
.fit-tether svg {stroke-width:2.3}
.fit-tether b {font:500 12px/1 var(--ui-num);letter-spacing:0;margin-top:3px}
.fit-drawer {
  position:absolute;left:479px;top:19px;width:455px;height:550px;
  padding:31px 38px 35px 52px;display:flex;flex-direction:column;pointer-events:auto;
  background:url('/assets/print/folio.webp') center / 100% 100% no-repeat;
  color:#d0d6d1;text-shadow:none;filter:drop-shadow(-6px 7px 11px #0009);animation:press-folio .46s var(--ease-out);
}
#dom-ui-root #inventory-panel[data-prepare-view=equipment] .inventory-header{top:19px;left:22px}
#inventory-panel[data-prepare-view=equipment] .inventory-context {line-height:20px;white-space:nowrap}
#inventory-panel .prepare-load {display:block;font-variant-numeric:tabular-nums;color:var(--ivory)}
#inventory-panel .prepare-load.is-over {color:var(--rust)}
.fit-drawer > * {flex:none}
.fit-nav{display:flex;gap:17px;align-items:center;height:34px;border-bottom:1px solid #8999904a}
#inventory-panel.is-prepare .body-link {text-decoration:underline;text-underline-offset:4px;text-decoration-color:#8ac1b778}
#inventory-panel.is-prepare .body-link:hover {color:var(--ivory)}
.fit-options span.fit-note {align-self:center;margin-right:5px}
.fit-sources {display:flex;flex-wrap:wrap;gap:6px 14px}
.fit-source {display:grid;gap:2px;font:13px/19px var(--ui-font)}
.fit-source b {color:var(--sea);font:500 14px/18px var(--ui-num)}
.fit-affinity {justify-content:space-between}
#inventory-panel .fit-exposure {margin:12px 0 8px;gap:7px}
.fit-exposure .fit-note {margin-left:6px}
.fit-forecast {background:var(--hair) top/100% 1px no-repeat;padding-top:1px}
.fit-forecast small {margin-left:12px}
.fit-forecast .fit-specific {font:500 14px/21px var(--ui-font);gap:4px 15px}
.fit-forecast .fit-specific dd {color:var(--sea)}
.fit-nav[hidden]{display:none}
#inventory-panel.is-prepare button.fit-section{height:33px;letter-spacing:1px;color:#a4b7b3;font:13px/1 var(--ui-title)}
#inventory-panel.is-prepare button.fit-section[aria-pressed=true]{color:#efdbc0;border-bottom:2px solid #cea37f}
#inventory-panel.is-prepare button.fit-section:hover{color:#fff}
.fit-options{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:3px 0 8px}
#inventory-panel.is-prepare button.fit-option{padding:5px 8px;font:13px/17px var(--ui-font);color:#d2ded7;border:1px solid #91aaa373;cursor:pointer;white-space:nowrap}
#inventory-panel.is-prepare button.fit-option:hover{color:#fff;border-color:#c59e70}
#inventory-panel.is-prepare button.fit-option[aria-pressed=true]{color:#f0d5b8;background:#a667332b;border-color:#dfaa75ba}
#inventory-panel .fit-cost{font:13px/20px var(--ui-font);margin:5px 0;color:#e2a48d}
#inventory-panel .fit-word{font:14px/21px var(--ui-title);color:#aedad3;margin:4px 0}
#inventory-panel .fit-sub{color:#dbc9a8;letter-spacing:1px;font:600 16px/25px var(--ui-title);margin:13px 0 4px}
.fit-scenarios{width:100%;border-collapse:collapse;font:13px/24px var(--ui-num);font-variant-numeric:tabular-nums}
.fit-scenarios tr{border-bottom:1px solid #8a9a9033}
.fit-scenarios th{color:#d4ceb9;font:500 13px/24px var(--ui-font);text-align:left;white-space:nowrap}
.fit-scenarios thead th{color:#cbbd9b}
.fit-scenarios td,.fit-scenarios th:not(:first-child){text-align:right}
.fit-scenarios .is-up{color:var(--sea)}
.fit-scenarios .is-down{color:var(--rust)}
.fit-effect{border-top:1px solid #83968b55;padding:6px 0;font:500 14px/25px var(--ui-title)}
.fit-effect>span,.fit-effect>button{float:right}
#inventory-panel .fit-effect p{clear:both;margin-top:6px}
#inventory-panel .fit-drawer .fit-facts{padding-right:6px}
#inventory-panel .fit-actions button:disabled{opacity:.48}
#inventory-panel .fit-identity h4{font-size:23px;line-height:28px}
#inventory-panel .fit-row{grid-template-columns:1fr 92px 26px 92px;font-size:13px;min-height:28px;letter-spacing:0}
#inventory-panel .fit-row b{font-size:13px}
#inventory-panel .fit-drawer p{margin:5px 0}
#inventory-panel .fit-drawer .fit-note{font-size:12.5px;line-height:19px}
.fit-heading {display:flex;align-items:center;gap:11px;height:31px;padding-bottom:7px;border-bottom:1px solid #aab8b066}
.fit-heading h3 {font:600 22px/28px var(--ui-title);letter-spacing:3px}
.fit-heading span {color:var(--sea);font:500 13px var(--ui-font)}
.fit-heading small {margin-left:auto;font:13px/1 var(--ui-font);color:#b9c4bf;letter-spacing:.7px}
.fit-grid {
  position:relative;display:flex;align-items:center;gap:8px;height:104px;
  border-bottom:1px solid #adb7b259;
}
.fit-tray {position:relative;display:flex;flex:1;min-width:0;gap:8px;overflow-x:auto;overflow-y:hidden;
  overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#96a6a36e transparent}
#inventory-panel button.fit-choice {flex:none;position:relative;width:85px;display:grid;gap:5px;place-items:center;align-content:center;height:100px}
#inventory-panel .fit-choice:focus-visible,#inventory-panel.is-prepare button.fit-slot:focus-visible {outline:none}
#inventory-panel.is-prepare button.fit-slot:focus-visible .fit-label {text-decoration:underline;text-underline-offset:5px;text-decoration-color:#a0bbb994}
#inventory-panel .fit-choice:focus-visible .fit-state {text-decoration:underline;text-underline-offset:3px}
#inventory-panel .fit-choice:focus-visible:not([aria-pressed=true]) {outline:1px dashed var(--fog);outline-offset:-2px}
.fit-choice .fit-image {width:67px;height:67px;transition:transform .2s var(--ease-out);filter:drop-shadow(1px 3px 4px #040809af) saturate(.83)}
.fit-choice:hover img,.fit-choice:focus-visible img {transform:translateY(-3px) rotate(-2deg)}
.fit-choice[aria-pressed=true] img {transform:scale(1.09) translateY(-2px);filter:drop-shadow(2px 4px 6px #121a1af2)}
.fit-choice[aria-pressed=true]::before {content:"";position:absolute;top:0;left:0;width:84px;height:88px;background:url('/assets/print/circle.svg') center/contain no-repeat;animation:press-arrive .17s both}
.fit-choice.is-worn[aria-pressed=true]::before {filter:saturate(.2);opacity:.7}
.fit-state {color:#c3cdc7;font:600 11.5px/16px var(--ui-title);height:16px;letter-spacing:1px;align-self:end}
.fit-choice[aria-pressed=true]:not(.is-worn) .fit-state {color:#d4a18f}
.fit-facts {flex:1 1 auto;min-height:0;overflow:auto;scrollbar-width:thin;scrollbar-color:#9cb2ad6e transparent;overscroll-behavior:contain;padding:12px 0 5px}
.fit-identity {display:flex;align-items:center;gap:12px;min-height:38px}
.fit-identity h4 {margin:0;font:600 27px/34px var(--ui-title);letter-spacing:2px}
.fit-grade,.fit-weight {color:var(--fog);font:500 13px/17px var(--ui-font);white-space:nowrap}
.fit-weight {margin-left:auto;font-variant-numeric:tabular-nums}
.fit-more {margin:8px 0;font:13px/22px var(--ui-font);color:#c6d2ca}
.fit-more summary {cursor:pointer;list-style:revert}
.fit-more summary:is(:hover,:focus-visible) {color:var(--ivory)}
.fit-drawer p {margin:5px 0 7px;white-space:pre-line;font:500 14px/21px var(--ui-title);letter-spacing:.45px}
.fit-drawer .fit-note {color:var(--fog);font:12px/19px var(--ui-font)}
.fit-specific {display:grid;grid-template-columns:auto 1fr;gap:3px 20px;margin:6px 0;font:13px/19px var(--ui-font)}
.fit-specific dt {color:var(--fog)}
.fit-specific dd {text-align:right}
.fit-comparison {border-top:1px solid #a1ada764;margin-top:9px;padding-top:5px}
.fit-highlights {margin:3px 0 7px}
.fit-highlights:empty {display:none}
#inventory-panel .fit-highlights .fit-row {min-height:23px}
#inventory-panel .fit-highlights .fit-row:not(.fit-key-row) b {font-size:14px}
/* Comparing different weapons adds reach and cadence. Keep the last
   disclosure visible above the fixed confirmation strip. */
.fit-facts:has(.fit-highlights .fit-row:nth-of-type(5)) {padding-top:5px}
.fit-facts:has(.fit-highlights .fit-row:nth-of-type(5)) .fit-identity {min-height:31px}
.fit-highlights:has(.fit-row:nth-of-type(5)) {margin:2px 0;padding-top:1px}
#inventory-panel .fit-highlights:has(.fit-row:nth-of-type(5)) .fit-row {min-height:21px}
#inventory-panel .fit-facts:has(.fit-highlights .fit-row:nth-of-type(5)) > :is(p,.fit-more) {margin:1px 0}
.fit-row {display:grid;grid-template-columns:1fr 94px 38px 94px;align-items:center;min-height:34px;font:600 14px/20px var(--ui-title);letter-spacing:1px}
.fit-row b {font:500 16px/1.4 var(--ui-num);text-align:right;letter-spacing:.1px;font-variant-numeric:tabular-nums}
.fit-row b:nth-child(2) {font-size:14.5px;color:#b4bfb9}
.fit-row i {display:grid;place-items:center;color:var(--fog)}
.fit-row svg {width:20px}
.fit-row .is-up {color:var(--sea);font-weight:600}
.fit-row .is-down {color:var(--rust);font-weight:600}
.fit-key-row,.fit-key-row b:nth-child(n) {font:500 12px/19px var(--ui-font);color:var(--fog);min-height:22px}
.fit-passive {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 7px;color:#b4c1bd;font:12px/18px var(--ui-font);margin-top:6px}
.fit-passive span {white-space:nowrap}
.fit-actions {display:flex;align-items:center;gap:9px;justify-content:space-between;min-height:53px;border-top:1px solid #a1ada764;padding-top:6px}
.fit-instead {font:12px/18px var(--ui-font);color:#aebdb9}
#inventory-panel .fit-actions button {letter-spacing:1px;transition:filter .2s,translate .2s;font:600 14px/1.45 var(--ui-title);white-space:nowrap}
#inventory-panel .fit-actions button:is(.fit-cancel,.fit-remove) {padding:6px 2px}
#inventory-panel .fit-actions button:hover {translate:0 -2px;color:#eef0e9}
#inventory-panel .fit-actions button.fit-apply {display:inline-flex;align-items:center;justify-content:center;gap:10px;background:url('/assets/print/tab.svg') center/100% 100% no-repeat;
  color:#192221;padding:0 6px 0 15px;width:137px;height:41px;font-size:16px;letter-spacing:2px;filter:drop-shadow(0 2px 3px #090f0e73)}
#inventory-panel .fit-actions button.fit-apply:hover {filter:brightness(1.08) drop-shadow(0 3px 4px #090f0eb3)}
#inventory-panel .fit-actions button:active {translate:0 1px}
#inventory-panel .fit-apply kbd {font:600 11px/18px var(--ui-num);letter-spacing:.2px;border:0}
.fit-empty {display:grid;justify-items:center;align-content:center;min-height:167px;gap:10px;padding:0 25px}
.fit-empty h4 {font:600 20px/26px var(--ui-title);letter-spacing:2px}
.fit-empty p {text-align:center;font:13px/22px var(--ui-font);color:var(--fog)}
.fit-empty>svg,.fit-empty .fit-tether svg {width:41px;height:44px}
.fit-drawer:has(.fit-grid:not([hidden])) .fit-empty {min-height:106px}
.fit-drawer:has(.fit-grid:not([hidden])) .fit-empty>svg,.fit-drawer:has(.fit-grid:not([hidden])) .fit-empty .fit-tether {display:none}
`;
