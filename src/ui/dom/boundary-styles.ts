/** Short notes fade in the upper margin. A blocked save remains actionable
 * until the store accepts it. These surfaces do not share dismissal timers. */
export const boundaryStyles = `
#toast-inline-queue {position:absolute;top:55px;left:50%;translate:-50% 0;z-index:1550;pointer-events:none;
  display:flex;align-items:center;flex-direction:column;gap:3px}
.toast-inline {position:relative;text-align:center;max-width:528px;width:max-content;overflow-wrap:anywhere;
  padding:8px 42px;pointer-events:none;letter-spacing:.85px;text-shadow:var(--shadow);font:600 15px/23px var(--ui-title);
  background:linear-gradient(90deg,transparent,#040e11cf 14% 86%,transparent);
  animation:print-note var(--note-duration) var(--ease-out) forwards}
.toast-inline[data-channel=pickup] {font:600 14px/21px var(--ui-font)}
@keyframes print-note {0%{opacity:0;translate:0 5px}13%,78%{opacity:1;translate:none}100%{opacity:0;translate:0 -3px}}
.toast-stamp {position:absolute;inset:0;display:grid;place-content:center;text-align:center;
  background:radial-gradient(ellipse,#081518db,#03090cec);pointer-events:auto;z-index:2010;
  cursor:pointer;white-space:pre-line;font:600 24px/1.8 var(--ui-title);letter-spacing:2px;padding:0 94px;
  animation:lamp-curtain .26s both}
.toast-stamp::before {content:"";height:53px;background:url('/assets/print/tide.svg') center/contain no-repeat;margin-bottom:18px}
#scene-transition-glow,#scene-transition-overlay {position:absolute;inset:0;z-index:2000;pointer-events:none}
#scene-transition-glow {background:radial-gradient(ellipse at center,transparent 21%,#050e10d1 65%,#020707 88%);
 box-shadow:inset 0 0 69px #44666366;animation:lamp-curtain .3s ease-in both}
#scene-transition-overlay {display:grid;place-content:center;white-space:pre-line;text-align:center;
  background:#000 radial-gradient(ellipse at 50% 45%,#0d1d20,transparent 70%);
  color:var(--ivory);font:600 18px/27px var(--ui-title);letter-spacing:2.3px}
#scene-transition-overlay::before {content:"";height:51px;margin-bottom:18px;
  background:url('/assets/print/lantern.svg') center/contain no-repeat;animation:lamp-curtain .21s ease-out both}
#scene-transition-overlay[data-direction=return]::before {background-image:url('/assets/print/tide.svg')}
#dom-ui-root :is(#inventory-settlement-retry,#save-retry-notice) {
  z-index:3000;inset:0;align-items:center;justify-content:flex-end;gap:16px;
  padding:50px 197px 84px;animation:lamp-curtain .26s ease-out both;
  background:linear-gradient(0deg,#02080bfa 3%,#061014e8 28%,#060e1282 53%,#0a141a24)
}
#dom-ui-root :is(#inventory-settlement-retry,#save-retry-notice)::before {
  content:"";width:286px;height:40px;
  background:url('/assets/print/lantern.svg') center / contain no-repeat,
    linear-gradient(90deg,transparent,#b4c4ba7a 33%,transparent 43% 57%,#b4c4ba7a 67%,transparent) center / 100% 1px no-repeat
}
#dom-ui-root :is(#inventory-settlement-retry,#save-retry-notice) button:focus-visible {
  outline:none;filter:brightness(1.09) drop-shadow(0 2px 0 #85a7a2);
}
#dom-ui-root :is(#inventory-settlement-retry,#save-retry-notice) .readout-note {
  text-align:center;font:600 16px/25px var(--ui-title);white-space:pre-line;letter-spacing:1px;color:#ddb7a9
}
#dom-ui-root:has(#inventory-settlement-retry) :is(#rift-hud,#rift-minimap,.titan-call,.field-help,.field-reticle) {display:none}
#dom-ui-root:has(.game-panel) .chaos-threshold-overlay {display:none}
@media(prefers-reduced-motion:reduce) {
 #dom-ui-root .toast-inline {animation:none!important}
 #dom-ui-root .inventory-discard.is-holding::after {animation-duration:var(--discard-hold-duration)!important}
}
`;
