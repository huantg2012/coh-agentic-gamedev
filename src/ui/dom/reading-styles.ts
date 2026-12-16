/** Typography and controls for the open ledger and in-world workstations.
 * Backdrops and documents are siblings, so a sheet cannot blur its own print. */
export const readingStyles = `
.game-panel-backdrop,.core-allocation-backdrop {position:absolute;inset:0;z-index:990;pointer-events:auto}
.game-panel-backdrop {background:radial-gradient(ellipse at 50% 41%,#0c1619a8,#02080af3);backdrop-filter:saturate(.68) blur(4px);
  animation:lamp-curtain .24s ease-out both}
.game-panel {
  position:absolute;inset:0;pointer-events:auto;z-index:1000;display:flex;flex-direction:column;
  font:500 13px/21px var(--ui-font);color:var(--ivory);text-shadow:var(--shadow);
  scrollbar-color:#a7b8b080 transparent;scrollbar-width:thin;
}
#dom-ui-root :where(.game-panel,.inventory-wrap) :where(button) {
  color:inherit;cursor:pointer;font:inherit;letter-spacing:inherit;text-shadow:inherit;
  border:0;background:none;transition:color .18s,opacity .18s,translate .22s var(--ease-out);
}
#dom-ui-root .game-panel :where(button:disabled) {cursor:default}
#dom-ui-root :is(.game-panel,.inventory-wrap) :is(.scroll-area,.decision-aside,.readout-detail) {
  min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#91b0ab80 transparent;
}
.panel-heading,.panel-title,.panel-reserve,.core-reserve,.key-hint-bar,.key-hint-bar>*,.readout-hero,
.stat-row,.readout-metric,.crt-tabs {display:flex;align-items:baseline}
.panel-heading {gap:16px;align-items:center;flex:none}
.panel-title {font:600 32px/44px var(--ui-title);letter-spacing:5px;flex:none}
.panel-reserve,.core-reserve {align-items:center;gap:7px;margin-left:auto;font:500 13px/21px var(--ui-font);color:var(--fog);letter-spacing:.9px}
.panel-reserve::before,.core-reserve::before {content:"";width:21px;height:25px;background:url('/assets/print/wood.svg') center/contain no-repeat}
.panel-reserve strong,.core-reserve strong {font:500 18px/22px var(--ui-num);color:var(--ivory)}
.key-hint-bar {position:relative;gap:21px;align-items:center;flex:none;color:var(--fog);font:500 12px/20px var(--ui-font);letter-spacing:.45px}
.key-hint-bar>* {gap:7px;white-space:nowrap}
#dom-ui-root .key-hint-bar :is([id],button) {margin-left:auto;cursor:pointer;color:#cfd6d0;font:600 14px/22px var(--ui-title);letter-spacing:1.2px;transition:color .2s,translate .2s}
#dom-ui-root .key-hint-bar :is([id],button):hover {color:#f1f3ed;translate:0 -2px}
#dom-ui-root :is(button.action-btn,button.paper-tab,.paper-tab) {
  display:inline-flex;align-items:center;justify-content:center;padding:8px 18px 9px 24px;min-height:38px;
  gap:12px;min-width:106px;letter-spacing:1.3px;cursor:pointer;
  color:#172323;text-shadow:none;font:700 15px/20px var(--ui-title);
  background:url('/assets/print/tab.svg') center / 100% 100% no-repeat;
  transition:translate .2s,filter .2s;filter:drop-shadow(0 3px 3px #01090959)
}
#dom-ui-root :is(.paper-tab,.action-btn) kbd {font-weight:600;border:0;letter-spacing:0}
#dom-ui-root :is(.paper-tab,.action-btn):hover:not(:disabled) {filter:brightness(1.09) drop-shadow(0 4px 4px #0006);translate:0 -1px}
#dom-ui-root :is(.paper-tab,.action-btn):active:not(:disabled) {translate:0 1px}
#dom-ui-root :is(.paper-tab,.action-btn):disabled {background:none;color:var(--dim);cursor:default;filter:none}
.crt-tabs {flex:none;align-items:center;gap:30px}
#dom-ui-root button.crt-tab {
  position:relative;display:flex;align-items:center;justify-content:center;
  font:500 17px/28px var(--ui-title);letter-spacing:2.6px;color:var(--fog);
  padding:0 2px;min-height:42px;white-space:nowrap
}
#dom-ui-root button.crt-tab:is(.is-selected,.tab-selected) {color:var(--ivory);font-weight:700}
#dom-ui-root button.crt-tab:hover {color:#f0f2eb;translate:0 -1px}
.crt-tab:is(.is-selected,.tab-selected)::after {
 content:"";position:absolute;bottom:0;left:-6px;right:-5px;height:4px;background:#bf7863;
 clip-path:polygon(0 64%,83% 4%,100% 34%,44% 76%,11% 99%);animation:press-select .26s var(--ease-out)
}
.stat-row,.readout-hero,.readout-metric {justify-content:space-between;gap:14px;padding:6px 0}
.stat-value,.readout-value,.stat-row>span:last-child {color:var(--ivory);font:500 15px/22px var(--ui-num)}
.stat-row>span:first-child,.readout-label {color:var(--fog);letter-spacing:.45px}
.readout-section,.section-title {color:#cfd7d0;font:600 17px/26px var(--ui-title);letter-spacing:1.7px;margin-bottom:8px}
.readout-hero {font:600 18px/26px var(--ui-title);letter-spacing:1.6px}
.readout-hero .readout-value {font:600 22px/28px var(--ui-title);color:var(--sea)}
.readout-note,.hint {color:var(--fog);font:500 12px/20px var(--ui-font);letter-spacing:.5px;overflow-wrap:anywhere}
.readout-copy {font:500 15px/24px var(--ui-title);letter-spacing:.8px;margin:12px 0}
.separator {margin:14px 0;height:1px;background:var(--stroke)}
.pbar-wrap {position:relative;height:5px;background:#51656575;box-shadow:0 1px 2px #01090b77}
.pbar-fill,.pbar-preview {height:100%;transition:width .24s var(--ease-out);background:var(--sea)}
.pbar-preview {position:absolute;background:repeating-linear-gradient(120deg,#b4dcd8 0 3px,#819d99 3px 4px)}
.pbar-wrap::after {position:absolute;content:"";inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),#112322b0 calc(10% - 1px) 10%)}
.decision-layout {min-height:0;display:grid;align-items:stretch;flex:1;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:26px}
.decision-main,.decision-aside {min-width:0}
.decision-main.scroll-area,.decision-aside {padding-right:7px}
.decision-aside {overflow-wrap:anywhere}
.inspect-l1 {font:600 21px/29px var(--ui-title);letter-spacing:1.8px}
.inspect-l2 {font:500 14px/22px var(--ui-title);color:var(--fog);letter-spacing:.6px;margin:9px 0}
.inspect-l3,.inspect-l4,.inspect-l5 {margin:12px 0}
.inspect-l3 {font:500 14px/24px var(--ui-font);color:var(--sea)}
.inspect-l4 {color:#d7ac9d}
.inspect-l5,.inspect-empty {font:500 13px/22px var(--ui-title);color:var(--fog)}
.station-print {width:100%;height:auto;color:#99b7b2;--figure-ink:#d0c9ab;animation:press-arrive .38s var(--ease-out)}
.station-print[data-figure=CORE] {--figure-ink:#a4d8cc;color:#bcb7a9}
.station-print[data-figure=PURIFIER] {--figure-ink:#9fcfc9;color:#a1b7b5}
.station-print[data-figure=STORAGE] {--figure-ink:#c9ad96;color:#aab7b3}
`;
