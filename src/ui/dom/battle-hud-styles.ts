/** Scoped to the transparent 960 × 640 field overlay, behind any game panel. */
export const battleStyles = `
.battle-hud {
  position:absolute;inset:0;pointer-events:none;overflow:hidden;
  font:500 13px/18px var(--ui-font);color:#f4e7c9;letter-spacing:.6px;white-space:nowrap;
  text-shadow:0 1px 2px #020706,0 0 5px #010605,0 0 9px #010605cc
}
.battle-hud [hidden],.battle-hud[hidden],
#dom-ui-root:has(.game-panel,.inventory-wrap,#inventory-settlement-retry) .battle-hud,
[data-crystal]:has(.titan-call:not([hidden])) .battle-heading,
[data-hand-focus="inspect"] .battle-heading,
#dom-ui-root:has(#toast-inline-queue .toast-inline) .battle-target:not([hidden])+.battle-hint { display:none }
.battle-heading {
  position:absolute;top:10px;left:50%;translate:-50% 0;text-align:center;
  background:radial-gradient(ellipse at top,#030909c9,transparent 73%) top / 100% 100% no-repeat
}
.battle-target {width:208px;margin:0 34px}
.battle-id {display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.battle-name {
  font:600 16px/21px var(--ui-title);letter-spacing:2px;color:#fff1d6;
  overflow:hidden;text-overflow:ellipsis
}
.battle-hp {font:500 13px/16px var(--ui-num);font-variant-numeric:tabular-nums;color:#f6dbbd}
.battle-health {
  position:relative;margin:4px 0 8px;height:5px;background:#160f0eeb;isolation:isolate;
  box-shadow:0 0 0 1px #221914,0 -1px 0 1px #ffe1a680,0 1px 0 1px #e9c18e8c,0 1px 5px 3px #020608ab
}
.battle-health::before,.battle-health::after {
  content:"";position:absolute;width:15px;height:8px;top:50%;translate:0 -50%;
  clip-path:polygon(0 50%,65% 33%,80% 0,100% 50%,80% 100%,65% 67%);background:#eed199
}
.battle-health::before {right:calc(100% + 3px)}
.battle-health::after {left:calc(100% + 3px);scale:-1 1}
.battle-lag,.battle-fill {position:absolute;inset:0;transform-origin:left}
.battle-lag {background:#ffd993}
.battle-fill {background:linear-gradient(#ffac83,#df6950 28%,#b23e32 70%,#872f27)}
.battle-hint {
  display:flex;justify-content:center;align-items:center;gap:15px;padding:2px 28px;
  background:linear-gradient(90deg,transparent,#08131588 20% 80%,transparent);
  color:#e4e5d9;font-size:12px
}
#dom-ui-root .battle-hint kbd {
  border:1px solid #c1bca58c;background:#07151757;color:#fff4d5;min-width:17px;
  padding:0 4px;font:600 11px/15px var(--ui-num)
}
.battle-notice {color:#ffe0b7}
.battle-notice:empty {display:none}
.battle-lock {
  position:absolute;left:0;top:0;width:96px;height:48px;translate:-50% -50%;
  filter:drop-shadow(0 1px 1px #090707) drop-shadow(0 0 2px #170d08b8);color:#ffe5ac
}
.battle-lock svg {display:block;width:100%;height:100%}
.battle-result {
  position:absolute;translate:-50% -50%;text-align:center;display:grid;justify-items:center;gap:2px;
  color:#fff1cd;filter:drop-shadow(0 1px 1px #100b08)
}
.battle-value {
  font:700 31px/1 Georgia,var(--ui-title);letter-spacing:-.8px;
  text-shadow:0 0 2px #29140d,0 1px 3px #100703,0 0 10px #b76632ad
}
.battle-type {
  font:600 12px/17px var(--ui-font);letter-spacing:1px;color:#f6dbaf;padding:0 14px;
  background:linear-gradient(90deg,transparent,#110e0ac9 22% 78%,transparent)
}
.battle-result[data-heavy] .battle-value {font-size:39px;color:#ffd08c}
.battle-result[data-killed] .battle-type {color:#ffae89}
.battle-result[data-tool] :is(.battle-value,.battle-type) {color:#b8fff1}
.battle-result[data-kind=miss] .battle-value {
  font:600 19px/25px Georgia,var(--ui-title);color:#c0d0d1;letter-spacing:2.8px;
  text-shadow:0 0 3px #060e11,0 1px 6px #000
}
.battle-result[data-kind=incoming] :is(.battle-value,.battle-type) {color:#ff927b}
.battle-result[data-kind=incoming] .battle-value {font-size:27px}
`;
