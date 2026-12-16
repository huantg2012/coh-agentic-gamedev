/** Print colours and key shapes shared by the tide table, kit and field. */
export const pressStyles = `
#dom-ui-root {
  --ui-title:"Songti SC","STSong","Noto Serif CJK SC","SimSun",serif;
  --ui-font:"PingFang SC","Microsoft YaHei",sans-serif;
  --ui-num:"Helvetica Neue",Arial,sans-serif;
  --ui-mono:var(--ui-num);
  --ivory:#d5dad4; --fog:#adbab8; --sea:#99beb9; --rust:#da9784;
  --ink:#10191a; --line:#abb8b445; --dim:#91a09d; --patina:#a29882;
  --ui-text:var(--ivory); --ui-muted:var(--fog); --ui-edge:var(--line);
  --gold:var(--patina);
  --edge:var(--stroke); --beam:linear-gradient(90deg,#d2dad011,transparent);
  --glass:linear-gradient(110deg,#192322f8,#131f1ef9);
  --shadow:0 1px 3px #000,0 0 7px #000e;
  --hair:linear-gradient(90deg,transparent,#a7b3aa73 25%,#a7b3aa73 70%,transparent);
  --stroke:linear-gradient(90deg,#b9c1b766, #abb4af30 84%,transparent);
  --ease-out:cubic-bezier(.2,.78,.3,1);
  font:13px/1.5 var(--ui-font);font-variant-numeric:tabular-nums;color:var(--ui-text);
  font-synthesis:none;user-select:none;
}
.engraving {display:inline-block;width:20px;height:20px;vertical-align:middle;flex:none;pointer-events:none}
#dom-ui-root [hidden] {display:none!important}
#dom-ui-root :is(button,[role=button]):focus-visible {outline:1px solid #a2bfba;outline-offset:3px}
#dom-ui-root button:disabled {cursor:default}
#dom-ui-root :is(kbd,.key,.hud-entry-key) {
  font:500 12px/17px var(--ui-num); color:inherit; white-space:nowrap; text-align:center;
  display:inline-block; padding:0 3px;letter-spacing:.3px; border-bottom:1px solid #bdc9c492;
}
#dom-ui-root .hud-report-entry {
  display:flex;align-items:center;gap:8px;color:inherit;cursor:pointer;pointer-events:auto;
  border:0;background:none;text-shadow:inherit;font:inherit;white-space:nowrap;
  transition:color .2s,translate .22s;
}
#dom-ui-root .hud-report-entry:is(:hover,:focus-visible):enabled {color:#f2f5ec;translate:0 -2px}
#dom-ui-root .hud-report-entry:disabled {opacity:.5}
#dom-ui-root .hud-report-entry kbd {
  font:600 11px/16px var(--ui-num);padding:0 5px;letter-spacing:.2px;border:1px solid #a5b5b19e;
}
#dom-ui-root .press-command {
  display:inline-flex;align-items:center;justify-content:center;gap:10px;
  font:600 18px/1.45 var(--ui-title);letter-spacing:2.5px;color:var(--ivory);text-shadow:var(--shadow);
}
#dom-ui-root :is(.press-command kbd,.prompt-key) {
  font:700 17px/26px Georgia,serif;min-width:26px;padding:0 4px;
  text-align:center;color:#162220;background:#bfc4bd;border-bottom:2px solid #878f8a;
  box-shadow:inset 0 -1px #1c2625;clip-path:polygon(0 8%,9% 0,90% 0,100% 11%,100% 87%,89% 100%,10% 100%,0 89%);
  text-shadow:none;letter-spacing:0;transition:scale .16s;
}
#dom-ui-root button:active .press-command kbd {scale:.9}
@keyframes press-arrive {from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
@keyframes press-select {from{opacity:.32;translate:-6px 0}to{opacity:1;translate:none}}
@keyframes press-folio {from{opacity:.55;translate:9px -5px;rotate:1.1deg}to{opacity:1;translate:none;rotate:none}}
@media(prefers-reduced-motion:reduce){
 #dom-ui-root *,#dom-ui-root *::before,#dom-ui-root *::after{
   transition-duration:0s!important;animation-delay:0s!important;animation-duration:.001ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important
 }
}
`;
