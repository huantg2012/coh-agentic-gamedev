/** The desk stays on the dark edge of the camera. The device gauge itself
 * is placed by the occlusion-aware chamber projection in allocation-panel. */
export const allocationStyles = `
.core-allocation-backdrop {
  background:linear-gradient(90deg,#06101410 20%,#0610145e 43%,#071012ee 63%,#071011fa 94%),
    radial-gradient(ellipse at var(--core-x,240px) var(--core-y,320px),transparent 22%,#03070983 77%);
  animation:lamp-curtain .27s ease-out both
}
#allocation-panel {animation:lamp-curtain .24s ease-out both}
#allocation-panel.core-closing {animation:close-work .06s ease-in both}
@keyframes close-work {to{opacity:0;translate:4px 0}}
.station-fallback {position:absolute;top:143px;left:98px;width:383px}
.world-object-name,.core-identity {
  position:absolute;display:grid;justify-content:center;align-items:center;
  padding:2px 15px;min-width:117px;white-space:nowrap;color:#cfd7d2;letter-spacing:4px;
  font:600 18px/28px var(--ui-title);text-shadow:var(--shadow);
  background:linear-gradient(90deg,transparent,#040b0e99 22% 78%,transparent);
  pointer-events:none;
}
.core-identity::after,.world-object-name::after {content:"";width:100%;position:absolute;inset:auto 0 -1px;height:1px;background:var(--hair)}
.world-object-name {z-index:994;left:clamp(25px,calc(var(--core-x) - 68px),248px);top:clamp(20px,calc(var(--core-y) - 220px),116px);width:136px}
.core-integrity {position:absolute;pointer-events:none;width:110px;min-height:91px;
  padding:6px 5px;text-shadow:var(--shadow);font:500 12px/17px var(--ui-font);letter-spacing:.45px;
  background:radial-gradient(ellipse at 52% 44%,#040b0edb 28%,transparent 77%)}
.core-integrity-label {display:flex;align-items:center;justify-content:space-between}
.core-integrity-condition {font-size:12px;color:var(--integrity-color);font-weight:600}
.core-integrity-value {font:500 20px/23px var(--ui-num);margin-top:3px;color:var(--ivory)}
.core-integrity-value small {font-size:13px;color:#c5d0ca}
.core-integrity .pbar-wrap {margin:6px 0 5px}
.core-integrity .pbar-fill {background:var(--integrity-color)}
.core-repair-preview {white-space:nowrap;color:var(--ivory);font-size:12px}
.core-repair-preview span {float:right;color:#a0d0c6}
.core-committed .core-integrity {--integrity-color:var(--sea)}
.core-committed .core-repair-preview {color:#b7dad6;animation:press-select .18s both}
.core-work {position:absolute;right:49px;width:334px;max-height:602px;overflow-y:auto;scrollbar-width:thin;padding:4px 3px 6px;
  letter-spacing:.6px;font:500 14px/22px var(--ui-font)}
.is-unanchored .core-work {top:50%;translate:0 -50%}
.is-unanchored .core-identity {left:228px;top:84px}
.is-unanchored .core-integrity {left:235px;top:452px}
.core-work-heading,.core-outcome,.core-actions,.core-controls,.core-yields {
  display:flex;align-items:center;justify-content:space-between;gap:8px
}
.core-work-heading .panel-title {font-size:29px;letter-spacing:3.5px}
.core-amount {position:relative;height:112px;margin:14px 0 0;display:flex;justify-content:space-between;align-items:end}
.core-dial {position:absolute;inset:0 14px auto;width:300px;height:auto;cursor:pointer;color:#a6bdb6;touch-action:manipulation}
.core-needle {transform-origin:145px 165px}
.core-amount[data-idle=true] .core-dial {opacity:.62;cursor:default}
.core-amount output {position:relative;display:flex;align-items:baseline;gap:8px;color:var(--fog);pointer-events:none;height:52px}
.core-amount strong {font:500 40px/47px var(--ui-num);letter-spacing:1px;color:var(--ivory)}
#allocation-panel .allocation-step {
  position:relative;color:var(--ivory);font:400 28px/38px Georgia,serif;min-width:46px;height:43px;
}
.allocation-step::after {content:"";position:absolute;inset:0;background:url('/assets/print/circle.svg') center/contain no-repeat;opacity:.62;filter:grayscale(.85)}
#allocation-panel .allocation-step:disabled {color:var(--dim);opacity:.57}
.allocation-step:disabled::after {opacity:.4}
.allocation-step:enabled:hover::after {filter:none;opacity:1;rotate:-8deg}
.core-efficiency {text-align:center;color:var(--fog);font:500 13px/20px var(--ui-title);letter-spacing:.85px;margin:4px 0 19px}
.core-outcome {border-top:1px solid var(--line);padding:11px 0;color:var(--fog)}
.core-outcome span:last-child {color:var(--ivory);font:500 19px/25px var(--ui-num)}
.core-work .core-remaining span:last-child {font-size:17px}
.core-work i {font:400 15px/19px var(--ui-title);color:var(--dim);margin:0 6px}
.core-work :is(.core-yields,.core-outcome) strong {color:var(--sea);font-weight:600}
.core-yield-heading {border-top:1px solid var(--line);padding-top:10px}
.core-yields {padding:6px 0;gap:16px;align-items:baseline}
.core-yields div {flex:1}
.core-yields span {font-size:12px;color:var(--fog)}
.core-yields b {display:block;white-space:nowrap;font:500 17px/24px var(--ui-num)}
.core-yield-note {font:500 12px/19px var(--ui-font);color:var(--fog);margin:3px 0 13px}
.core-reason {min-height:25px;color:#b4c5bd;letter-spacing:.75px;font:500 14px/21px var(--ui-title)}
.core-reason[data-error=true] {color:var(--rust)}
.core-actions {margin-top:20px}
#alloc-close {font:600 15px/23px var(--ui-title);letter-spacing:1.4px}
.core-controls {margin-top:21px;color:var(--fog);font:12px/19px var(--ui-font)}
#allocation-panel .core-controls button:disabled {color:#889491}
#allocation-panel :is(.core-controls button:enabled,#alloc-close):hover {color:#e9f1e7;translate:0 -2px}
`;
