import { glyph, type SymbolName } from './engraving';

// Etched chapter emblems are decorative. The text headings remain the accessible names.
export function stencil(name: SymbolName) {
  const svg = glyph(name)
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    .replace('currentColor', 'white');
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
const chapters: Record<string, SymbolName> = {
  '#status-panel': 'ledger',
  '#growth-panel': 'growth',
  '#defense-panel': 'offering',
  '#allocation-panel': 'flame',
  '#loadout-panel': 'pack',
  '#impact-result-panel': 'waves',
  '#rift-result-panel': 'return',
  '#rift-result-panel[data-outcome=lost]': 'wound',
  '.pause-menu-panel': 'pause',
  '.pause-menu-panel.scene-menu-preparing': 'lamp',
  '.pause-menu-panel:is([data-mode=confirmAbandon],[data-mode=confirmOverwrite])': 'danger',
  '#inventory-panel': 'pack',
  '#inventory-panel[data-prepare-view=pollution]': 'rift',
};
export const journalStyles = `
${Object.entries(chapters)
  .map(([sel, n]) => `#dom-ui-root ${sel}{--chapter:${stencil(n)}}`)
  .join('\n')}
#dom-ui-root {
 --stud:radial-gradient(circle,#100e08 1px,#efce94 1.6px,#a67942 2.6px,#081315 3px,transparent 4px);
 --corners:var(--stud) left 5px top 5px/12px 12px no-repeat,var(--stud) right 5px top 5px/12px 12px no-repeat,var(--stud) left 5px bottom 5px/12px 12px no-repeat,var(--stud) right 5px bottom 5px/12px 12px no-repeat;
 --paper:var(--corners),radial-gradient(ellipse at 85% -10%,#4e675f4a,transparent 53%),radial-gradient(ellipse at -8% 53%,#72604527,transparent 48%),repeating-linear-gradient(120deg,#e7ecdd03 0 1px,transparent 1px 4px),var(--glass);
 --selected:linear-gradient(90deg,#af773f45,#e8ad5e12),linear-gradient(180deg,#d1b06d44 1px,transparent 1px calc(100% - 1px),#d1b06d44 calc(100% - 1px));
}
#dom-ui-root .game-panel-backdrop{background:radial-gradient(ellipse at 48% 36%,#0a181a59,#03090bce);backdrop-filter:blur(3px)}
#dom-ui-root :is(.core-allocation-backdrop,.inventory-prepare-backdrop,#impact-backdrop,#rift-result-backdrop){
 background:linear-gradient(90deg,#020a0c24,#06111522 24%,#040b0fc4 64%,#020709e8),linear-gradient(0deg,#03090caa,transparent 25% 73%,#03090c93);backdrop-filter:none
}
#dom-ui-root:has(.game-panel) :is(#rift-hud,#rift-minimap,.field-help,.field-reticle,#loot-search-channel,#loot-search-prompt,#rift-encounter-log,#haven-atmosphere-line,[data-crystal-affliction]){visibility:hidden;pointer-events:none}
#dom-ui-root .game-panel{--ui-title:"Songti SC","STSong","Noto Serif CJK SC",serif;color:var(--ui-text);font:13px/21px var(--ui-font);text-shadow:0 1px 2px #0008;scrollbar-color:#9a8561 #0c171a}
#dom-ui-root :is(.game-panel:not(.core-allocation),.core-work){
 box-sizing:border-box;padding:27px 32px 19px;background:var(--paper);
 border:1px solid #b19362b5;box-shadow:inset 0 0 0 4px #071215c9,inset 0 0 0 5px #b7a37630,inset 0 0 56px #01050788,0 14px 50px #0008;
}
#dom-ui-root .game-panel:not(.core-allocation)::before{display:block;opacity:.066}
#dom-ui-root .game-panel:not(.core-allocation)::after{display:block;inset:5px;background:var(--hair) top/100% 1px no-repeat,var(--hair) bottom/100% 1px no-repeat;opacity:.84}
#dom-ui-root .game-panel :is(.panel-heading,.inventory-header){display:flex;align-items:center;gap:12px;flex:none;min-height:45px;border-bottom:1px solid var(--line);margin:0 0 15px;padding:0 0 11px}
#dom-ui-root :is(.game-panel .panel-title,.game-panel .inventory-title,.core-work-heading){
 display:flex;align-items:center;gap:12px;letter-spacing:3px;color:var(--ivory);font:600 24px/32px var(--ui-title);margin:0;flex:none;
}
#dom-ui-root :is(.panel-title,.inventory-title,.core-work-heading)::before{content:"";display:inline-block;width:28px;height:28px;background:var(--gold);mask:var(--chapter) center/contain no-repeat}
#dom-ui-root .game-panel>.panel-title{padding-bottom:12px;margin:0 0 15px;border-bottom:1px solid var(--line)}
#dom-ui-root .panel-reserve,#dom-ui-root .core-reserve{display:flex;align-items:center;gap:7px;margin-left:auto;color:var(--fog);font:13px/21px var(--ui-font);letter-spacing:0}
#dom-ui-root .panel-reserve::before{content:"";width:18px;height:18px;mask:${stencil('flame')} center/contain;background:var(--gold)}
#dom-ui-root .panel-reserve strong{color:var(--gold);font:18px/23px var(--ui-mono)}
#dom-ui-root .game-panel .key-hint-bar{border-top:1px solid var(--line);padding:12px 0 0;margin-top:14px;min-height:37px;gap:5px 16px;font:12px/20px var(--ui-font);color:var(--fog)}
#dom-ui-root .key-hint-bar [id]:hover,#dom-ui-root .key-hint-bar [id]:hover .key{color:var(--gold)}
#dom-ui-root .key-hint-bar [id$=close-btn]{margin-left:auto}
#dom-ui-root .game-panel :is(.scroll-area,.readout-detail,.inspect-dock){scrollbar-color:#9e8459 #112125;scrollbar-width:thin}
#dom-ui-root .game-panel :is(.readout-section,.section-title){font:600 15px/22px var(--ui-title);color:var(--gold);letter-spacing:1.5px}
#dom-ui-root .game-panel :is(.readout-note,.readout-label,.stat-label,.slot-info,.hint,.crt-empty-why,.crt-empty-next,.inspect-empty){font:12px/20px var(--ui-font);color:var(--fog)}
#dom-ui-root .readout-copy,#dom-ui-root .game-panel .inspect-dock{font:13px/23px var(--ui-font);color:var(--ui-text)}
#dom-ui-root .readout-hero{align-items:center;border-bottom:1px solid var(--line);padding:5px 0 13px;margin:0 0 11px;gap:16px}
#dom-ui-root .readout-hero .readout-label{color:var(--ivory);font:600 16px/24px var(--ui-title)}
#dom-ui-root .readout-hero :is(strong,.readout-value){color:var(--gold);font:22px/29px var(--ui-mono)}
#dom-ui-root .game-panel :is(.stat-row,.readout-metric){font:13px/21px var(--ui-font);color:var(--ui-text)}
#dom-ui-root .game-panel :is(.stat-value,.readout-metric .readout-value){font:14px/21px var(--ui-mono);color:var(--ivory)}
#dom-ui-root .game-panel .readout-metric{border-left:1px solid var(--line);padding:4px 0 4px 11px}
#dom-ui-root .game-panel .readout-metrics{padding:9px 0}
#dom-ui-root .game-panel .separator{background:var(--line)}
#dom-ui-root .game-panel :is(.pbar-wrap,.stat-bar,.dmg-bar-wrap){height:5px;background:#02090b;outline:1px solid #c5ac793b}
#dom-ui-root .game-panel :is(.pbar-fill,.dmg-bar-fill,.stat-bar-fill){background-image:linear-gradient(#fff3,transparent 65%,#0003)!important}
#dom-ui-root .game-panel .crt-tabs{gap:5px;border-bottom:1px solid var(--line);margin:0 0 17px;align-items:center}
#dom-ui-root .game-panel .crt-tabs .crt-tab{position:relative;font:14px/23px var(--ui-font);letter-spacing:2px;color:var(--fog);padding:4px 19px 9px}
#dom-ui-root .game-panel .crt-tab:hover{color:var(--ivory)}
#dom-ui-root .game-panel .crt-tab:is(.is-selected,.tab-selected){color:var(--gold);background:linear-gradient(transparent,#c8934b24);border-bottom-color:var(--gold)}
#dom-ui-root .game-panel .crt-tab:is(.is-selected,.tab-selected)::after{content:"";position:absolute;left:50%;bottom:-4px;width:6px;height:6px;background:var(--gold);box-shadow:0 0 7px #f39242a8;rotate:45deg}
#dom-ui-root .game-panel :is(.action-btn,.core-actions button){color:var(--gold);border:1px solid #dabb7e88;background:linear-gradient(#d4a15422,#d495340b);padding:6px 13px;font:13px/20px var(--ui-font);cursor:pointer}
#dom-ui-root .game-panel :is(.action-btn,.core-actions button):hover:not(:disabled){color:var(--ivory);background:#d7ac7540;border-color:var(--gold)}
#dom-ui-root .game-panel :is(.action-btn,.core-actions button,.allocation-step):disabled{cursor:default;color:#93a3a2;background:#172225;border-color:#3d4b4c}
#dom-ui-root .game-panel :is(.slot-cell,.item-tile,.upgrade-card,.module-report-row){background:#020b0e6e;border:1px solid #b6b09333;border-left:2px solid transparent;transition:background-color .15s,color .15s}
#dom-ui-root .game-panel :is(.slot-cell,.item-tile,.upgrade-card,.module-report-row):hover{border-color:#e4c38985}
#dom-ui-root .game-panel :is(.slot-selected,.tile-selected,.card-selected,.module-report-row.is-selected){border-left-color:var(--gold);background:var(--selected);color:var(--gold)}
#dom-ui-root .game-panel :is(.slot-label,.inventory-kind,.card-name,.slot-name,.inspect-l1){color:var(--ivory);font:14px/22px var(--ui-font)}
#dom-ui-root :is(.inspect-l2,.inspect-l3){color:var(--fog)}
#dom-ui-root .inspect-l4{color:var(--gold)}
#dom-ui-root .inspect-l5{color:var(--sea)}
/* Report: keep the three actual devices in a single, directly comparable index. */
#dom-ui-root #status-panel{left:80px;top:48px;width:800px;height:544px}
#dom-ui-root .module-report-layout{grid-template-columns:218px minmax(0,1fr);gap:30px}
#dom-ui-root .module-report-list{gap:9px}
#dom-ui-root .module-report-row{padding:12px 16px 12px 69px;font:13px/23px var(--ui-mono);min-height:86px;color:var(--fog);cursor:pointer}
#dom-ui-root .module-report-row .engraving{position:absolute;top:25px;left:18px;width:33px;height:33px;color:inherit}
#dom-ui-root .module-report-row .readout-label{font:600 16px/22px var(--ui-title);letter-spacing:2px;color:var(--ivory)}
#dom-ui-root .module-report-row .pbar-wrap{margin:6px 0 0}
#dom-ui-root .module-report-layout .readout-hero{margin:2px 0 13px}
#dom-ui-root .module-report-layout .readout-copy{font:16px/26px var(--ui-title);margin:8px 0 22px}
#dom-ui-root .module-report-layout .readout-metrics{margin:11px 0;padding-block:10px}
#dom-ui-root .module-report-layout .readout-metric .readout-value{font-size:18px;color:var(--sea);margin-top:6px}
#dom-ui-root .readout-empty{padding:18px 20px;background:linear-gradient(90deg,#b49c7111,transparent);border-left:1px solid var(--line)}
/* A hinged work surface next to the real 3D machine. */
#dom-ui-root .game-panel.world-interaction{left:319px;top:50px;width:621px;height:540px}
#dom-ui-root .world-object-name,#dom-ui-root .core-identity{font:600 18px/27px var(--ui-title);color:var(--ivory);letter-spacing:4px;background:var(--beam);text-shadow:0 2px 4px #000}
#dom-ui-root .world-object-name{top:56px;left:80px;width:160px;padding:5px 0}
#dom-ui-root .world-interaction .decision-layout{grid-template-columns:minmax(0,1fr) 203px;gap:16px}
#dom-ui-root .decision-aside{border-left:1px solid var(--line);padding-left:16px}
#dom-ui-root #growth-panel .decision-layout{grid-template-columns:minmax(0,1fr) 238px}
#dom-ui-root #growth-panel .growth-level-line{margin-bottom:4px}
#dom-ui-root #growth-panel .healing-content{max-width:100%}
#dom-ui-root #growth-panel .healing-change{margin:3px 0;padding-bottom:5px}
#dom-ui-root #growth-panel .healing-cost{margin:5px 0;padding:5px 0;display:grid;grid-template-columns:1fr 1fr;column-gap:40px}
#dom-ui-root #growth-panel .healing-cost :is(.growth-name,p){grid-column:1/-1}
#dom-ui-root #growth-panel .healing-content [data-healing-reason]{font:12px/18px var(--ui-font);margin:0}
#dom-ui-root #growth-panel:has(.healing-content) .key-hint-bar{margin-top:5px}
#dom-ui-root #growth-panel .healing-content :is(.readout-section,p){margin:3px 0}
#dom-ui-root #growth-panel .healing-content .stat-row{padding-block:1px}
#dom-ui-root #growth-panel .upgrade-card{padding:12px 10px;gap:8px}
#dom-ui-root #growth-panel :is(.growth-card-meta,.growth-level,.growth-level-line,.growth-condition,.growth-effect,.growth-effect-total,.growth-consequences){font-size:12px;line-height:20px;color:var(--fog)}
#dom-ui-root #growth-panel .growth-name{font:600 19px/29px var(--ui-title);color:var(--ivory)}
#dom-ui-root #growth-panel :is(.growth-cost,.growth-state-shortfall,.card-cost,.growth-category){color:var(--gold)}
#dom-ui-root #growth-panel :is(.growth-gain,.growth-after,.growth-state-ready){color:var(--sea)}
#dom-ui-root #growth-panel .growth-state-locked{color:#ec9983}
#dom-ui-root .slot-grid .slot-cell{min-height:72px;padding:11px 8px}
#dom-ui-root .core-work{left:579px;width:354px;max-height:580px;overflow-y:auto;scrollbar-width:thin;padding:27px 26px 22px}
#dom-ui-root .core-work-heading{justify-content:flex-start;letter-spacing:2px;font-size:21px}
#dom-ui-root .core-integrity{background:#091418db;padding:6px;width:104px;box-sizing:border-box;border-top:1px solid var(--line);color:var(--ivory);box-shadow:0 3px 12px #0005}
#dom-ui-root .core-integrity-label{gap:5px;color:var(--ivory);font:12px/18px var(--ui-font)}
#dom-ui-root .core-integrity-value{font:18px/24px var(--ui-mono);color:var(--ivory)!important}
#dom-ui-root .core-integrity-value small{font-size:12px;color:var(--fog)}
#dom-ui-root .core-integrity[data-condition=damaged] .core-integrity-condition{color:var(--gold)}
#dom-ui-root .core-integrity:is([data-condition=failed],[data-condition=danger]) .core-integrity-condition{color:var(--rust)}
#dom-ui-root .core-amount{margin:19px 0 10px;padding:10px 0;border-block:1px solid var(--line);background:linear-gradient(90deg,transparent,#c8944821,transparent)}
#dom-ui-root .core-amount strong{font:30px/38px var(--ui-mono);color:var(--gold)}
#dom-ui-root .allocation-step{cursor:pointer;width:37px;height:35px;font-size:20px;border:1px solid var(--line);color:var(--gold)}
#dom-ui-root :is(.core-unit,.core-controls,.core-reason,.core-efficiency,.core-yield-heading,.core-yield-note,.core-yields>div>span,.core-outcome>span:first-child,.core-actions button span){font:12px/19px var(--ui-font);color:var(--fog)}
#dom-ui-root .core-yields{padding:9px 0}
#dom-ui-root .core-yields b,#dom-ui-root .core-outcome>span:last-child{font:15px/22px var(--ui-mono);color:var(--ivory)}
#dom-ui-root .core-outcome{border-bottom:1px dotted var(--line);padding-block:7px}
#dom-ui-root .core-actions{gap:12px;margin-top:10px}
#dom-ui-root .core-actions button{flex:1}
#dom-ui-root .core-controls{margin-top:12px;display:flex;justify-content:space-between;font-size:11px}
/* Pause, departures and records */
#dom-ui-root .scene-menu-pause{width:396px;left:282px;top:50%;translate:0 -50%;max-height:582px;overflow:auto;text-align:center}
#dom-ui-root .scene-menu-pause>.panel-title{justify-content:center;font-size:27px}
#dom-ui-root .scene-menu-pause .pause-menu-list{gap:4px;margin:13px 0}
#dom-ui-root .pause-menu-row{min-height:38px;display:flex;justify-content:center;align-items:center;padding:5px;letter-spacing:2px;font:15px/22px var(--ui-font);color:#cbd4ca}
#dom-ui-root .pause-menu-row.is-selected{color:#ffda96;background:var(--beam)}
#dom-ui-root .pause-menu-row::before,#dom-ui-root .pause-menu-row::after{position:static;content:"";margin:0 16px;width:5px;height:5px;rotate:45deg;background:transparent}
#dom-ui-root .pause-menu-row.is-selected::before,#dom-ui-root .pause-menu-row.is-selected::after{background:currentColor;box-shadow:0 0 6px #f4b25b66}
#dom-ui-root .scene-menu-pause .key-hint-bar{justify-content:center;margin:0 0 10px;font-size:11px;gap:6px 12px}
#dom-ui-root .scene-menu-pause .hint{color:var(--rust);margin-top:13px!important;text-align:center!important}
#dom-ui-root .scene-menu-pause:is([data-mode=confirmAbandon],[data-mode=confirmOverwrite]) .panel-title{color:var(--rust)}
#dom-ui-root .scene-menu-preparing .rift-preparation-log{height:auto;min-height:90px;justify-content:center;align-items:center}
#dom-ui-root .rift-preparation-line{font:13px/20px var(--ui-font);color:var(--dim)}
#dom-ui-root .rift-preparation-line.is-current{font:600 16px/24px var(--ui-title);color:var(--ivory)}
#dom-ui-root .scene-menu-preparing .panel-title::before{animation:pump-pulse 1.8s ease-in-out infinite alternate}
@keyframes pump-pulse{from{opacity:.54}to{filter:drop-shadow(0 0 6px #ffac51)}}
/* End-of-run reports and urgent exceptions */
#dom-ui-root #impact-result-panel,#dom-ui-root #rift-result-panel{left:367px;top:63px;width:553px;height:514px;max-height:514px;transform:none}
#dom-ui-root #rift-result-panel{height:auto;top:50%;translate:0 -50%}
#dom-ui-root #rift-result-panel[data-outcome=lost] .panel-title{color:var(--rust)}
#dom-ui-root [data-result-narration]{font:600 15px/24px var(--ui-title);color:var(--ivory);margin:5px 0 11px}
#dom-ui-root .scene-menu-result .stat-grid{gap:7px 24px}
#dom-ui-root .scene-menu-result .stat-row{justify-content:space-between;border-bottom:1px dotted var(--line)}
#dom-ui-root .scene-menu-result .pill{padding:4px;color:var(--sea)}
#dom-ui-root .dmg-row{padding-block:6px;color:var(--ivory)}
#dom-ui-root :is(#save-retry-notice,.field-retry){width:440px!important;left:260px!important;top:auto!important;bottom:30px;padding:20px 26px!important;border-color:var(--rust)}
#dom-ui-root :is(#save-retry-notice,.field-retry) .readout-note{color:var(--ivory);font-size:14px}
#dom-ui-root .toast-inline{font:13px/22px var(--ui-font);text-shadow:0 1px 4px black}
#dom-ui-root #toast-inline-queue .toast-inline{padding:6px 28px;background:var(--beam),linear-gradient(90deg,transparent,#071014ed 16% 84%,transparent);font-size:13px}
#dom-ui-root .toast-stamp{font:600 34px/1.5 var(--ui-title);color:var(--ivory);letter-spacing:6px;text-shadow:0 0 18px #ae6b32,0 1px 6px #000}
#dom-ui-root #defense-panel .readout-empty{grid-column:1/-1;width:100%}
#dom-ui-root .report-plate{display:grid;grid-template-columns:320px 1fr;gap:30px;flex:1;min-height:0;grid-template-rows:minmax(0,1fr);align-items:center}
#dom-ui-root .report-plate .scroll-area{max-height:100%;height:auto;border-left:1px solid var(--line);padding:8px 0 8px 24px}
.tide-plate{width:320px;display:block}
.phase-scale{display:flex;justify-content:space-between;padding:0 42px 32px;color:var(--fog);letter-spacing:2px}
.phase-scale .active{color:var(--gold);text-shadow:0 0 10px #e7962c}
.report-seal{position:relative;width:180px;height:180px;display:grid;place-items:center;margin:auto;border:1px solid var(--line);border-radius:50%;outline:1px dashed var(--line);outline-offset:9px;background:radial-gradient(#ad7f3933,transparent 75%)}
.report-seal .engraving{color:var(--gold);width:99px;height:99px;stroke-width:.55}
#dom-ui-root :is([data-mode=confirmAbandon] .pause-menu-row[data-index="1"],[data-mode=confirmOverwrite] .pause-menu-row[data-index="0"]){color:var(--rust)}
#dom-ui-root #scene-transition-overlay{background:radial-gradient(ellipse,#122428,#050d10 70%)!important;font:600 19px/28px var(--ui-title)!important;letter-spacing:3px;color:var(--ivory)!important;flex-direction:column;gap:18px}
#scene-transition-overlay::before{content:"";width:46px;height:46px;background:var(--gold);mask:${stencil('lamp')} center/contain no-repeat}
@media(prefers-reduced-motion:reduce){#dom-ui-root .toast-inline{animation:none!important}}
`;
