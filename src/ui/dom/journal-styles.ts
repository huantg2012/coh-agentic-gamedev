/** One open ledger. Selection changes only replace the drawing and notes,
 * leaving list scroll, focus and the cover itself in place. */
export const journalStyles = `
#status-backdrop {
  background:linear-gradient(110deg,#071115e3,#061014b8 42%,#071113d4),linear-gradient(0deg,#03080bed,transparent 48%,#040b0ddd);
}
#status-panel {padding:37px 42px 24px;gap:20px;animation:press-arrive .24s var(--ease-out)}
#status-panel .panel-heading {height:54px;padding-bottom:10px;background:var(--stroke) bottom/100% 1px no-repeat}
#status-panel .crt-tabs {margin-left:87px;gap:38px;height:100%}
#status-panel .crt-tab::after {bottom:-8px}
#status-inventory-host {position:relative;min-height:0;flex:1;display:flex}
#status-panel :is(.module-report-layout,.report-plate,.decision-layout) {
  display:grid;grid-template-columns:minmax(0,1fr) 403px;gap:32px;min-height:0;flex:1
}
#status-panel .ledger-leaf {
  background:url('/assets/print/folio.webp') center / 100% 100% no-repeat;
  min-height:0;margin:-7px -6px -4px 0;padding:33px 38px 31px 48px;text-shadow:none;
  filter:drop-shadow(-7px 9px 14px #0105088c);animation:press-folio .42s var(--ease-out);
}
.module-report-list {display:flex;justify-content:center;flex-direction:column;min-height:0;padding:2px 17px 5px 7px}
.device-illustration {height:260px;min-height:0;margin:0 0 9px;flex-shrink:1;display:grid;place-items:center}
.device-illustration .station-print {width:91%;height:100%;filter:drop-shadow(2px 4px 8px #0008)}
#status-panel .module-report-row {position:relative;flex:none;display:grid;
  grid-template-columns:76px 1fr 102px;align-items:center;gap:19px;text-align:left;
  padding:0 0 0 18px;height:55px;letter-spacing:1.3px;
  color:var(--fog);font:500 16px/24px var(--ui-title)}
.module-report-row .pbar-wrap {height:6px}
.module-report-row .pbar-fill {display:block;background:#8a9a95}
.module-report-row .device-number {font:500 18px/21px var(--ui-num);letter-spacing:.1px;text-align:right}
.device-number small {color:var(--dim);font-size:14px}
.module-report-row.is-selected .pbar-fill {background:var(--sea)}
#status-panel .module-report-row:is(.is-selected,:hover),.module-report-row:is(.is-selected,:hover) .readout-label {color:var(--ivory)}
.module-report-row.is-selected::before,#status-panel .item-tile.tile-selected::before {
  content:"";position:absolute;right:calc(100% + 1px);top:calc(50% - 8px);height:16px;width:52px;
  background:repeating-linear-gradient(95deg,#a55441 0 1px,#914635 1px 2px);clip-path:polygon(0 2%,100% 0,86% 50%,100% 99%,0 100%);
  animation:press-select .25s var(--ease-out)
}
#status-panel .module-report-row:focus-visible {outline:none}
.device-facts {animation:press-arrive .28s var(--ease-out)}
.device-facts .readout-hero {padding-top:1px}
.device-facts .readout-hero .readout-value {font:500 24px/29px var(--ui-num)}
.device-facts .readout-note:last-child {margin-top:10px}
#status-panel .readout-empty {padding-top:26px}
#status-panel .key-hint-bar {height:29px}
#status-panel .report-seal,.tide-dial {display:flex;flex-direction:column;justify-content:center;align-items:center;gap:8px}
.report-seal .station-print {width:83%}
.tide-dial {margin-right:10px}
.tide-leaf-title {font:600 25px/32px var(--ui-title);color:var(--ivory);letter-spacing:3px}
.tide-plate {width:97%;animation:press-arrive .28s both}
.phase-scale {display:flex;width:91%;justify-content:space-around;font:500 16px var(--ui-title);letter-spacing:2px;color:var(--fog)}
.phase-scale .active {position:relative;font-weight:700;color:var(--sea)}
.phase-scale .active::after {content:"";position:absolute;inset:auto -10px -6px;height:1px;background:var(--hair)}
#status-inspect-dock .station-print {height:172px;margin-bottom:19px}
#status-panel .readout-list {margin-top:17px}
#status-panel .item-tile {padding:14px 5px 14px 20px;position:relative;display:flex;justify-content:space-between;
 font:500 15px/24px var(--ui-title);cursor:pointer;color:var(--fog);letter-spacing:1px;background:var(--stroke) top /100% 1px no-repeat}
#status-panel .item-tile.tile-selected {color:var(--ivory);font-weight:600}
#status-panel .item-tile.tile-selected::before {width:12px;left:0}
`;
