/** The risk selection looks through the open side of the pump hall. */
export const departureStyles = `
.inventory-prepare-veil {position:absolute;inset:0;width:960px;height:640px;z-index:1090;pointer-events:none}
#dom-ui-root:has([data-prepare-view="pollution"]) .inventory-prepare-backdrop {
  background:linear-gradient(90deg,#070b0e24, #080c0f85 29%,#0b1416ef 48%,#081115f5),
    linear-gradient(0deg,#040a0eea,transparent 25%,transparent 81%,#050d0fa1);
  backdrop-filter:none;
}
#dom-ui-root:has([data-prepare-view="pollution"]) .inventory-prepare-backdrop.has-actor-region {
  mask-image:radial-gradient(ellipse var(--actor-rx) var(--actor-ry) at var(--actor-cx) var(--actor-cy),transparent 50%,black 136%)
}
#dom-ui-root #inventory-panel.is-prepare {
  position:absolute;inset:0;width:960px;height:640px;border:0;box-shadow:none;background:none;display:block;
  padding:0;font:500 13px/20px var(--ui-font);color:var(--ivory);z-index:1100;overflow:hidden;
}
#dom-ui-root #inventory-panel.is-prepare::after,#dom-ui-root #inventory-panel.is-prepare::before,
#dom-ui-root #inventory-panel.is-prepare .inventory-title::before {display:none}
#dom-ui-root #inventory-panel.is-prepare .inventory-header {
  position:absolute;left:37px;top:33px;display:flex;align-items:center;gap:16px;width:auto;
  min-height:0;margin:0;padding:0;border:0;text-shadow:var(--shadow);z-index:3;pointer-events:none;
}
#dom-ui-root #inventory-panel.is-prepare .inventory-title {
  font:600 33px/43px var(--ui-title);letter-spacing:5px;margin:0;padding:0;color:#d8ded8;
}
#inventory-panel.is-prepare .inventory-context {padding-left:15px;border-left:1px solid #a59d8d7d;letter-spacing:.6px;font:500 13px/18px var(--ui-font);color:#a4c3bd}
#inventory-panel.is-prepare .inventory-prepare-viewport {position:absolute;inset:0;pointer-events:none}
#inventory-panel.is-prepare button {background:none;color:inherit;border:none;cursor:pointer;font:inherit;padding:0;pointer-events:auto}
#inventory-panel.is-prepare .inventory-bottom {
  position:absolute;inset:auto 35px 18px;height:34px;min-height:0;padding:0;margin:0;border:0;text-shadow:var(--shadow);
}
#inventory-panel.is-prepare .inventory-bottom-row {display:flex;height:100%;align-items:center;gap:21px}
#inventory-panel.is-prepare .inventory-message {position:absolute;bottom:36px;left:0;width:435px;
  color:#d8b6a9;font:500 12px/17px var(--ui-font);margin:0;min-height:0;text-align:left}
#inventory-panel[data-prepare-view=equipment] .inventory-message {left:auto;right:0;bottom:31px;width:440px;text-align:right}
#inventory-panel.is-prepare .inventory-message:empty {display:none}
#inventory-panel.is-prepare button:is(.inventory-close,.inventory-primary,.inventory-prepare-back) {
  font:600 14px/21px var(--ui-title);display:inline-flex;align-items:baseline;gap:10px;letter-spacing:1px;
  text-shadow:inherit;white-space:nowrap;color:#c8d0cc;transition:translate .2s,color .2s;
}
#inventory-panel.is-prepare button.inventory-primary {margin-left:auto;flex-direction:row-reverse}
#inventory-panel.is-prepare button.inventory-primary:disabled {color:#85928f;cursor:default}
#inventory-panel.is-prepare button:is(.inventory-close,.inventory-primary,.inventory-prepare-back):enabled:hover {color:#f3f5ef;translate:0 -2px}
#inventory-panel.is-prepare .inventory-key-help {font:12px/18px var(--ui-font);color:var(--fog)}
#inventory-panel[data-prepare-view=equipment] .inventory-key-help {display:none}
#inventory-panel[data-prepare-view=equipment] .inventory-prepare-back {order:-1}
#inventory-panel[data-prepare-view=equipment] button.inventory-close {font:12px/18px var(--ui-font);color:var(--fog);padding-left:17px;border-left:1px solid var(--line)}
#dom-ui-root #inventory-panel[data-prepare-view=pollution] .inventory-header {left:434px;top:41px}
#inventory-panel .inventory-prepare-pollution {position:absolute;top:93px;left:422px;width:483px;height:479px;animation:press-arrive .4s var(--ease-out);pointer-events:auto}
.inventory-grade-choice {--grade:#9fbdb9;position:relative;font:500 14px/22px var(--ui-font)}
.inventory-grade-choice[data-severity=medium] {--grade:#bbb6a2}
.inventory-grade-choice[data-severity=severe] {--grade:#d79582}
.rift-print {color:var(--grade);width:100%;height:auto;display:block;mask-image:linear-gradient(90deg,transparent,#000 14%,#000 87%,transparent);animation:print-shift .55s var(--ease-out) both}
@keyframes print-shift {from{opacity:.22;scale:1.05}to{opacity:.78;scale:1}}
.inventory-grade-options {display:flex;justify-content:space-around;align-items:center;gap:24px;margin:0 6px 18px}
#inventory-panel button.inventory-grade-option {position:relative;min-height:42px;letter-spacing:3px;font:500 17px/26px var(--ui-title);color:var(--fog);transition:translate .22s,color .22s}
#inventory-panel button.inventory-grade-option[aria-pressed=true] {font-weight:700;color:var(--grade)}
#inventory-panel button.inventory-grade-option:hover {color:#f2f4ec;translate:0 -2px}
.inventory-grade-option[aria-pressed=true]::before {content:"";position:absolute;bottom:0;left:-9px;right:-9px;height:3px;background:var(--grade);clip-path:polygon(0 19%,86% 6%,100% 32%,55% 68%,15% 95%);animation:press-select .23s both}
#inventory-panel .inventory-grade-option:focus-visible {outline-offset:4px}
#inventory-panel button.inventory-grade-option:focus-visible[aria-pressed=true] {outline:none;text-shadow:0 0 10px var(--grade)}
.inventory-grade-facts {margin:22px 14px 0;display:grid;grid-template-columns:max-content 1fr max-content;gap:6px 18px;align-items:baseline;animation:press-arrive .32s var(--ease-out)}
.inventory-grade-fact {display:contents}
.inventory-grade-fact-label {color:#9eafab;font-size:13px;letter-spacing:1px}
.inventory-grade-risk {font:600 24px/30px var(--ui-title);color:var(--grade);letter-spacing:2px}
.inventory-grade-facts > .inventory-grade-risk {grid-column:1/-1}
.inventory-grade-horizon {display:flex;align-items:baseline;gap:17px;white-space:nowrap}
.inventory-grade-sight {font-size:16px;color:#dfdfce;font-variant-numeric:tabular-nums}
.inventory-grade-description {grid-column:2/-1;color:#c7cfcb;white-space:pre-line;min-height:49px}
.inventory-grade-preparation {grid-column:2/-1;padding-top:6px}
.inventory-grade-resources {grid-area:1/3;display:flex;align-items:baseline;gap:12px;white-space:nowrap}
.inventory-grade-reward {color:var(--grade)}
.has-destinations .rift-print {height:98px;transform:scaleX(1.57);transform-origin:center}
.has-destinations .inventory-grade-options {margin-bottom:14px}
.has-destinations .inventory-grade-facts {margin-top:14px;row-gap:4px}
.has-destinations .inventory-grade-description {min-height:44px}
.has-destinations .inventory-grade-preparation {padding:0;line-height:19px}
.rift-destination {margin:0 14px;padding:9px 0 10px;border-block:1px solid #abbbae40;--tone:#c4d1ca}
.rift-destination[data-relation=matched] {--tone:#9fd2c4}
.rift-destination[data-relation=foreign] {--tone:#e5a48f}
.rift-route-caption,.rift-relation {display:flex;align-items:baseline;gap:18px}
.rift-route-caption {justify-content:space-between;color:#abbdb8;font-size:13px;line-height:19px}
.rift-route-caption span:first-child {letter-spacing:2px;color:#d8ded8}
.rift-destination-options {display:grid;grid-template-columns:repeat(3,1fr);margin:5px 0 6px;gap:6px}
#inventory-panel.is-prepare .rift-world {min-height:37px;letter-spacing:1px;font:600 16px/22px var(--ui-title);color:#c5d0cc;
  border:1px solid #b1cac038;transition:color .2s,background .2s}
#inventory-panel.is-prepare .rift-world:disabled {color:#889691;cursor:default;border-color:#b1cac01a}
#inventory-panel.is-prepare .rift-world:enabled:hover {background:#95b9b313}
#inventory-panel.is-prepare .rift-world[aria-pressed=true] {border-color:var(--tone);color:var(--tone);
  background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--tone) 12%,transparent),transparent)}
#inventory-panel .rift-home {color:#9fd2c4;margin-left:7px;letter-spacing:0;font:500 12px/16px var(--ui-font)}
.rift-relation {font:500 13px/21px var(--ui-font);font-variant-numeric:tabular-nums;color:#c8d2cf}
.rift-relation strong {color:var(--tone);white-space:nowrap;letter-spacing:.4px}
/* Keep the keeper in place. The confirmation occupies the same bound page. */
#inventory-panel:has(.rift-danger) :is(.fit-room .fit-drawer,.inventory-bottom,.fit-sockets,.fit-body>svg,.fit-knobs,.inventory-context,.inventory-close) {visibility:hidden}
#inventory-panel .rift-danger {z-index:5;--grade:var(--rust);animation:press-arrive .24s var(--ease-out);padding-top:45px}
#inventory-panel .rift-danger-source {color:var(--fog);font:500 13px/22px var(--ui-font);letter-spacing:1.5px}
#inventory-panel .rift-danger h2 {margin:8px 0 14px;font:600 30px/42px var(--ui-title);letter-spacing:4px}
.rift-danger .rift-print {height:125px}
#inventory-panel .rift-danger-info {margin:16px 0 auto;padding-top:13px;background:var(--stroke) top left/100% 1px no-repeat}
#inventory-panel .rift-danger h3 {color:var(--rust);font:600 22px/32px var(--ui-title);letter-spacing:2px}
#inventory-panel .rift-danger p {margin:6px 0;font:500 16px/25px var(--ui-title);letter-spacing:1px}
#inventory-panel .rift-danger .rift-danger-remedy {color:var(--fog);font:500 13px/22px var(--ui-font);letter-spacing:.5px}
#inventory-panel .rift-danger-actions {border:none;background:var(--stroke) top left/100% 1px no-repeat;padding-top:15px}
#inventory-panel .rift-danger-actions button:focus-visible {outline:none}
#inventory-panel .rift-danger-actions .fit-apply:not(:focus):not(:hover) {filter:brightness(.76)}
#inventory-panel.is-prepare .risk-accepted {color:var(--rust);font:600 16px/26px var(--ui-title);letter-spacing:1.3px;padding:5px 0 5px 14px}
#inventory-panel.is-prepare .risk-accepted:is(:hover,:focus-visible) {text-decoration:underline;text-underline-offset:6px}
#inventory-panel .rift-danger .rift-danger-controls {color:var(--fog);font:500 12px/18px var(--ui-font);letter-spacing:.3px;margin:10px 0 0;text-align:right}
.inventory-prepare-narration {position:absolute;bottom:10px;left:14px;width:450px;color:#bbc5c0;font:500 15px/23px var(--ui-title);letter-spacing:1.2px;text-shadow:var(--shadow)}
.inventory-grade-legacy {padding:119px 22px;font:600 18px/30px var(--ui-title)}
#inventory-panel[data-prepare-view=pollution] .inventory-key-help {margin-left:auto}
#inventory-panel[data-prepare-view=pollution] button.inventory-primary {margin-left:21px;font-size:17px}
`;
