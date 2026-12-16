export const havenStyles = `
#purif-hud,#purif-prompt {position:absolute;z-index:32;text-shadow:var(--shadow);pointer-events:none}
#purif-hud {
  inset:0;
  background:linear-gradient(0deg,#030708c4,transparent 18%),
    radial-gradient(ellipse 369px 126px at 6% 99%,#05090ae3,transparent),
    radial-gradient(ellipse 235px 123px at 94% 99%,#060909b8,transparent);
}
.purif-hud-details {position:absolute;left:30px;bottom:25px;display:flex;align-items:center;gap:11px;min-height:63px}
.tide-print {width:70px;filter:drop-shadow(0 2px 2px #030808ab) drop-shadow(-1px 0 4px #020809a6)}
.tide-heading {display:flex;align-items:baseline;gap:19px;font:600 18px/26px var(--ui-title);letter-spacing:2.5px}
.tide-heading span {font:500 14px/21px var(--ui-title);letter-spacing:1.5px;color:#aac9c4}
.purif-readout-slot {display:flex;align-items:baseline;gap:13px;font:500 12px/20px var(--ui-font);letter-spacing:.5px;white-space:nowrap}
.purif-readout-slot span:first-child {color:var(--fog)}
.purif-readout-slot:is([data-grade="heavy"],[data-grade="extreme"]) span:last-child {color:var(--rust)}
.purif-supplies,.purif-hud-kindling {display:flex;align-items:center;gap:7px;font:500 13px/22px var(--ui-font);letter-spacing:.6px}
.purif-supplies {position:absolute;right:34px;bottom:33px;gap:13px}
.purif-hud-kindling img {width:23px;filter:drop-shadow(0 1px 1px #000)}
.purif-hud-kindling b {font:500 16px/1 var(--ui-num)}
#purif-report-entry {padding:6px 0}
#purif-report-entry::before {content:"";width:1px;height:14px;margin-right:4px;background:#9d9686b3}
#purif-prompt {bottom:30px;left:50%;translate:-50% 0;text-align:center}
.purif-prompt-inner {
  pointer-events:auto;cursor:pointer;display:grid;justify-items:center;gap:6px;padding:4px 9px;
  background:none;border:0;white-space:nowrap;text-shadow:inherit;color:var(--ivory);
  filter:drop-shadow(0 2px 3px #030708b3);animation:press-arrive .29s var(--ease-out) both;
}
.purif-prompt-inner strong {transition:translate .23s}
.purif-prompt-inner:hover strong {translate:3px 0}
.purif-preview {font:500 12px/18px var(--ui-font);letter-spacing:.6px;color:#bbc6c3}
.purif-prompt-hints {display:flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;
  font:12px/19px var(--ui-font);color:#b9c5c1;animation:press-arrive .4s var(--ease-out) both}
.purif-prompt-hints kbd:not(:first-child) {margin-left:4px}
#haven-atmosphere-line,#purification-rest-line {
  position:absolute;left:166px;width:628px;bottom:121px;text-align:center;pointer-events:none;
  font:600 15px/24px var(--ui-title);letter-spacing:1px;color:#d2d9d3;text-shadow:var(--shadow);z-index:30;
}
#dom-ui-root:has(.game-panel,.inventory-wrap) :is(#purif-hud,#purif-prompt,#haven-atmosphere-line,#purification-rest-line){visibility:hidden}
`;
