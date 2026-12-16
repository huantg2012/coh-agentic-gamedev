/** The lantern travels between options without rebuilding the entire menu.
 * Only the owner of an actual transition may reveal the next impression. */
export const pauseStyles = `
#dom-ui-root .pause-menu-backdrop {
  position:absolute;inset:0;pointer-events:auto;z-index:1410;
  background:linear-gradient(90deg,#030b0e26,#07101273 40%,#050b0ded 62%,#070f11fa),
    linear-gradient(#040b0ccc,transparent 33%,transparent 62%,#050b0dbb);
  backdrop-filter:saturate(.78) blur(1.1px);animation:lamp-curtain .25s ease-out both
}
@keyframes lamp-curtain {from{opacity:0}to{opacity:1}}
#dom-ui-root .game-panel.pause-menu-panel {
  position:absolute;inset:0 0 0 auto;z-index:1411;pointer-events:auto;
  width:470px;height:640px;padding:0 55px 0 62px;display:flex;justify-content:center;
  flex-direction:column;background:none;box-shadow:none;border:0;text-shadow:var(--shadow)
}
#dom-ui-root .game-panel.pause-menu-panel::before,#dom-ui-root .game-panel.pause-menu-panel::after,
#dom-ui-root .pause-menu-panel .panel-title::before {display:none}
.pause-sheet {display:flex;flex-direction:column;animation:press-arrive .32s var(--ease-out)}
#dom-ui-root .pause-menu-panel .panel-title {
  font:600 33px/46px var(--ui-title);margin:0 0 9px;letter-spacing:5px;color:var(--ivory)
}
#dom-ui-root .pause-menu-panel .readout-note {
  color:var(--fog);font:500 14px/23px var(--ui-title);letter-spacing:.6px;margin:0;
  max-height:135px;overflow:auto;min-height:27px;white-space:pre-line
}
#dom-ui-root .pause-menu-panel:is([data-mode=confirmAbandon],[data-mode=confirmOverwrite]) .readout-note {color:#d6b2a6}
.pause-menu-list {display:flex;flex-direction:column;align-items:start;margin:34px 0;gap:4px}
#dom-ui-root .pause-menu-row {
  background:none;position:relative;text-align:left;display:flex;align-items:center;gap:12px;border:0;
  padding:0 0 0 24px;margin-left:-24px;min-height:44px;cursor:pointer;color:#aab8b5;
  font:500 18px/25px var(--ui-title);letter-spacing:2px;transition:color .2s,translate .3s var(--ease-out);
  outline:none;text-shadow:inherit
}
#dom-ui-root .pause-menu-row::before {content:"";position:absolute;left:-12px;top:10px;
  width:21px;height:24px;background:url('/assets/print/lantern.svg') center / contain no-repeat;
  opacity:0;translate:-9px 0;transition:opacity .17s,translate .29s var(--ease-out)}
#dom-ui-root .pause-menu-row::after {content:"";width:49px;height:1px;background:var(--stroke);scale:0 1;transform-origin:left;transition:scale .32s var(--ease-out)}
#dom-ui-root .pause-menu-row.is-selected {font-weight:600;color:#e2e5df;translate:9px 0}
#dom-ui-root .pause-menu-row.is-selected::before {opacity:1;translate:none}
#dom-ui-root .pause-menu-row.is-selected::after {scale:1}
#dom-ui-root .pause-menu-row.is-destructive {color:var(--rust)}
#dom-ui-root .pause-menu-row:focus-visible {outline:none}
#dom-ui-root .pause-menu-row:active {translate:12px 1px}
#dom-ui-root .pause-menu-panel .key-hint-bar {
  display:flex;flex-wrap:wrap;gap:23px;letter-spacing:.7px;padding:18px 0 0;margin:0;border:0;
  background:var(--stroke) top/100% 1px no-repeat;color:var(--fog);font:12px/19px var(--ui-font)
}
.pause-menu-panel .key-hint-bar kbd {margin-right:3px}
.pause-menu-panel[data-mode=preparing] .rift-print {width:390px;margin:12px 0 12px -25px;--grade:#9cb7af;transition:clip-path .72s var(--ease-out)}
.pause-menu-panel[data-stage=layout] .rift-print {clip-path:inset(0 0 0 0);mask-image:radial-gradient(ellipse,#000 10%,transparent 66%)}
.pause-menu-panel[data-stage=surface] .rift-print {mask-image:radial-gradient(ellipse,#000 32%,transparent 80%)}
.rift-preparation-log {display:flex;flex-direction:column;gap:7px;min-height:112px;margin:14px 0}
.rift-preparation-line {color:var(--dim);display:flex;align-items:baseline;gap:10px;font:500 14px/24px var(--ui-title);letter-spacing:1px}
.rift-preparation-line.is-current {color:var(--ivory);font:600 18px/27px var(--ui-title);animation:press-arrive .35s both}
.rift-preparation-activity {letter-spacing:3px;color:var(--sea);animation:lamp-breathe 1.45s ease-in-out infinite alternate}
@keyframes lamp-breathe {from{opacity:.25}to{opacity:1}}
#dom-ui-root .pause-menu-panel[data-mode=preparing] .pause-menu-list {margin:12px 0 0}
#dom-ui-root .pause-menu-panel[data-mode=preparing] .pause-menu-row {color:var(--fog);translate:none;font:500 14px/24px var(--ui-font);letter-spacing:1px}
#dom-ui-root .pause-menu-panel[data-mode=preparing] .pause-menu-row:hover {color:var(--ivory)}
#dom-ui-root .pause-menu-panel[data-mode=preparing] .pause-menu-row::before {display:none}
`;
