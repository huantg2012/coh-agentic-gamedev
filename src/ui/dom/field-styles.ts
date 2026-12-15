/** The field instruments and the journal share the same palette, inlay and keys. */
export const fieldStyles = `
.field-loading{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse,#122428,#050d10 70%);gap:20px;color:var(--ivory);font:600 16px/24px var(--ui-title);letter-spacing:6px}
.field-loading progress{appearance:none;width:245px;height:3px;accent-color:var(--gold);background:#243435;border:0}
.field-loading progress::-webkit-progress-bar{background:#243435}
.field-loading progress::-webkit-progress-value{background:var(--gold);box-shadow:0 0 8px #eb9246}
#dom-ui-root{
 --gold:#ebc184;--ivory:#f3e8cd;--sea:#8cd5cb;--rust:#f88b70;
 --fog:#aebfba;--ink:#081216;--line:#b99c6959;--dim:#859b9d;
 --ui-font:"PingFang SC","Microsoft YaHei",sans-serif;--ui-title:"Songti SC","STSong","Noto Serif CJK SC",serif;
 --ui-mono:"SFMono-Regular","Menlo",Consolas,monospace;--ui-text:#e1dfd0;--ui-muted:var(--fog);--ui-edge:var(--line);
 --hair:linear-gradient(90deg,transparent,#cfac73 22%,#f1d69c 50%,#cfac73 78%,transparent);
 --beam:var(--hair) top/100% 1px no-repeat,var(--hair) bottom/100% 1px no-repeat,linear-gradient(90deg,transparent,#d6984124 25%,#eaa85438 50%,#d6984124 75%,transparent);
 --glass:linear-gradient(110deg,rgba(17,33,36,.97),rgba(8,20,24,.96) 54%,rgba(6,14,17,.98));
 --edge:linear-gradient(90deg,#e0b06860,#e0b0681a,transparent);
 font-variant-numeric:tabular-nums;
}
.engraving{width:20px;height:20px;flex:none;display:inline-block;vertical-align:middle;pointer-events:none}
#dom-ui-root :is(kbd,.key,.hud-entry-key,.prompt-key){font:12px/19px var(--ui-mono);color:var(--ivory);text-shadow:0 1px 3px #000;display:inline-block;vertical-align:middle;min-width:21px;text-align:center;padding:0 5px;letter-spacing:0;border-radius:3px;border:1px solid #c8b28499;border-bottom-width:2px;background:linear-gradient(#293233e8,#10191bed);box-shadow:0 2px 4px #0005;white-space:nowrap}
#dom-ui-root button:focus-visible,#dom-ui-root [role=button]:focus-visible{outline:1px solid var(--gold);outline-offset:2px}
.instrument{display:grid;place-items:center;position:absolute;width:68px;height:68px;color:var(--gold);background:radial-gradient(closest-side,#283335,#0d1b1ef7 66%,#091013 68%,#624a2e 72%,#071114 78%,#071114 94%,transparent 96%);filter:drop-shadow(0 2px 4px #0008)}
.instrument .bezel{position:absolute;width:100%;height:100%;overflow:visible}
.instrument .meter{stroke:var(--sea);stroke-dasharray:var(--vital,24) 100;transition:stroke-dasharray .28s ease}
.instrument .index{transform-origin:center;transform:rotate(var(--pressure,45deg));transition:transform .2s ease}
.instrument .engraving{width:28px;height:28px;filter:drop-shadow(0 0 6px #ffd47855)}
.instrument[data-phase=crest]{--vital:94;--pressure:172deg}
.instrument[data-phase=ebb]{--vital:60;--pressure:265deg}
#dom-ui-root .device-plate{color:var(--ivory);font:12px/18px var(--ui-font);text-shadow:0 1px 3px #000}
#dom-ui-root #purif-hud{inset:0 0 auto;opacity:1;width:auto;pointer-events:none}
#dom-ui-root .purif-hud-inner{position:absolute;min-width:154px}
#dom-ui-root .purif-hud-details,#dom-ui-root #rift-hud-status-stack{position:absolute;top:18px;left:18px;width:max-content;min-width:230px;min-height:76px;padding:10px 32px 10px 77px;gap:6px;justify-content:center;background:var(--edge) 30px 0/88% 1px no-repeat,var(--edge) 30px 100%/88% 1px no-repeat,linear-gradient(90deg,transparent,#061317ee 26%,#061317d9 78%,transparent)}
#dom-ui-root .purif-hud-inner{inset:0;height:auto;align-items:flex-end;gap:6px;padding:21px 22px 0 0}
#dom-ui-root .purif-hud-inner .purif-hud-details{top:18px;left:18px;right:auto;transform:none}
#dom-ui-root .instrument{top:50%;left:0;transform:translateY(-50%)}
#dom-ui-root .purif-hud-details .purif-readout-slot{justify-content:flex-start;align-items:center;gap:9px}
#dom-ui-root .purif-hud-details .purif-readout-slot span{font-size:12px!important}
#dom-ui-root .purif-hud-details .purif-readout-slot:first-of-type span{color:var(--ivory)!important;font:600 16px/23px var(--ui-title)!important;letter-spacing:1px}
#dom-ui-root .purif-hud-details .purif-readout-slot:first-of-type span:first-child{display:none}
#dom-ui-root .purif-hud-details .purif-readout-slot:first-of-type span:last-child{font:13px/20px var(--ui-font)!important;color:var(--sea)!important;padding-left:11px;border-left:1px solid var(--line)}
#dom-ui-root :is(.purif-hud-kindling,#purif-report-entry,#rift-hud-resource-stack){background:linear-gradient(270deg,#091619f5,#091619c9 77%,transparent);border-right:2px solid #d9af6d;align-items:center}
#dom-ui-root .purif-hud-kindling{height:35px;padding:0 13px 0 28px;gap:7px;min-width:146px}
#dom-ui-root .purif-hud-kindling span:first-of-type{font:13px/20px var(--ui-font)!important;color:var(--ivory)!important}
#dom-ui-root .purif-hud-kindling span:last-child{font:17px/22px var(--ui-mono)!important;min-width:37px;text-align:right}
#dom-ui-root .purif-hud-kindling .engraving{color:var(--gold)}
#dom-ui-root #purif-report-entry{margin:0;padding:5px 13px 5px 27px;gap:10px;font:12px/20px var(--ui-font);letter-spacing:1px;color:var(--ivory);opacity:1;pointer-events:auto;border-right-color:#77aaab}
#dom-ui-root #purif-report-entry:hover{color:var(--gold)}
#dom-ui-root :is(#purif-prompt,#loot-search-prompt,#rift-extract-prompt){bottom:24px;text-align:center;color:var(--ivory);max-width:498px;white-space:nowrap}
#dom-ui-root :is(.purif-prompt-inner,.purif-prompt-hints,#loot-search-prompt,#rift-extract-prompt){padding:8px 44px;background:var(--hair) top/100% 1px no-repeat,var(--hair) bottom/100% 1px no-repeat,linear-gradient(90deg,transparent,#061015e6 18%,#061015e6 82%,transparent);text-shadow:0 2px 4px #000}
#dom-ui-root :is(.purif-prompt-inner,#loot-search-prompt,#rift-extract-prompt){font:600 16px/24px var(--ui-title);letter-spacing:2px;min-width:191px;animation:field-rise .2s ease-out}
#dom-ui-root :is(.purif-prompt-inner kbd,.prompt-key,#rift-extract-prompt kbd){border-color:var(--gold);color:var(--gold);font:600 14px/21px var(--ui-mono);min-width:25px}
#dom-ui-root .purif-prompt-inner .purif-readout-slot{align-items:center;gap:10px}
#dom-ui-root .purif-prompt-inner .purif-readout-slot+.purif-readout-slot{margin:5px 0 1px;opacity:1;letter-spacing:.5px}
#dom-ui-root .purif-prompt-inner .purif-readout-slot span{font-size:12px!important}
#dom-ui-root .purif-prompt-inner .engraving{color:var(--gold);margin-right:-4px}
#dom-ui-root .purif-prompt-hints{opacity:1;align-items:center;gap:8px}
.purif-prompt-hints kbd:not(:first-child){margin-left:9px}
#dom-ui-root :is(#haven-atmosphere-line,#purification-rest-line,#rift-encounter-log){color:#fff1d6!important;font:600 15px/25px var(--ui-title)!important;letter-spacing:1px;text-shadow:0 1px 4px #000,0 1px 8px #000!important;background:linear-gradient(90deg,transparent,#060f13b5 35%,#060f13b5 65%,transparent)}
#dom-ui-root :is(#haven-atmosphere-line,#purification-rest-line){top:516px!important}
#dom-ui-root #rift-hud-status-stack{width:252px;padding-block:9px;gap:7px}
#dom-ui-root #rift-hud-status-stack .instrument{top:40px}
#rift-hud .instrument .meter{stroke:var(--gold)}
#rift-hud .instrument .index{color:var(--sea)}
#rift-hud.critical .instrument,#rift-hud.critical .instrument .meter{color:var(--rust);stroke:var(--rust)}
#dom-ui-root #rift-hud-status,#dom-ui-root #rift-hud-chaos{opacity:1;width:144px}
#dom-ui-root .rift-readout-header{margin-bottom:2px;align-items:center}
#dom-ui-root .rift-hud-label,#dom-ui-root .rift-hud-state{color:var(--ivory);font:12px/16px var(--ui-font);letter-spacing:.7px}
#dom-ui-root .rift-hud-state{position:absolute;top:0;left:43px;letter-spacing:0;margin:0;color:var(--sea)!important;font-size:10px}
#dom-ui-root #rift-hud-status .rift-hud-state{color:var(--rust)!important}
#dom-ui-root .rift-hud-value{font:13px/17px var(--ui-mono)}
.field-gauge{outline:1px solid #c1bfa446;outline-offset:1px;background:#020808!important}
.field-gauge::after{content:"";position:absolute;inset:0;background:linear-gradient(#ffffff45,transparent 55%,#0004),repeating-linear-gradient(90deg,transparent 0 13.4px,#091217a6 13.4px 14.4px)}
#dom-ui-root #rift-hud-resource-stack{min-width:146px;right:21px;top:20px;padding:6px 11px 6px 24px;gap:1px}
#dom-ui-root #rift-hud-resource-stack > :is(div,button){display:grid;align-items:center;justify-content:start;grid-template-columns:18px 30px 89px;gap:4px;width:100%;height:22px;color:var(--ivory);padding:0;font:12px/20px var(--ui-font);text-shadow:0 1px 3px black}
#dom-ui-root #rift-hud-resource-stack .engraving{color:var(--gold);width:16px;height:16px}
#dom-ui-root .field-value{font:13px/18px var(--ui-mono);justify-self:end;white-space:nowrap}
#dom-ui-root #rift-hud-burden::after{content:"Tab";position:absolute;left:-32px;top:1px;padding:0 5px;font:11px/17px var(--ui-mono);color:var(--ivory);background:#081416cd;border:1px solid #dec89866}
#dom-ui-root #rift-hud-effects{opacity:1;gap:4px;margin:1px 0 0 -62px}
#dom-ui-root .device-effect{align-items:center;justify-content:space-between}
#dom-ui-root .device-effect-name,#dom-ui-root .device-effect-time{font:12px/17px var(--ui-font);color:var(--ivory)}
#dom-ui-root #rift-hud-tools{bottom:21px;left:21px;width:244px;padding:5px 22px 5px 10px;background:linear-gradient(90deg,#091317ef,#071216c2 77%,transparent);border-left:2px solid #d6a96f;opacity:1;filter:none;gap:3px}
#dom-ui-root .rift-equipment-row{grid-template-columns:24px 32px minmax(0,1fr) auto;color:var(--ivory);align-items:center}
#dom-ui-root .rift-equipment-row img[src*="/outfit/"]{image-rendering:auto;object-fit:contain;filter:drop-shadow(0 1px 2px #010606)}
#dom-ui-root .rift-equipment-row.is-empty{opacity:.73;min-height:17px}
#dom-ui-root .rift-equipment-row.is-empty img{height:14px}
#dom-ui-root .rift-equipment-row span{font-size:12px;color:inherit}
#dom-ui-root .rift-equipment-row .rift-equipment-key,#dom-ui-root .rift-equipment-row .rift-equipment-uses{color:var(--gold)}
#dom-ui-root .rift-equipment-row.is-empty::before{position:absolute;content:"";margin-left:8px;width:6px;height:6px;border:1px solid #cfa76e88;rotate:45deg}
#dom-ui-root #rift-minimap{bottom:19px;right:22px;opacity:1;padding:8px 8px 0;background:radial-gradient(circle at 50% 41px,#070e10b8 37px,#d8b678 38px,transparent 39px);filter:drop-shadow(0 2px 5px #000)}
#rift-minimap::before{position:absolute;content:"";inset:0 0 auto;height:82px;background:repeating-conic-gradient(#edd09b 0 1deg,transparent 1deg 12deg);mask:radial-gradient(closest-side,transparent 83%,black 85% 98%,transparent 100%)}
#dom-ui-root .rift-minimap-legend{text-align:center;letter-spacing:1px;color:var(--ivory);background:#091418cb;font:11px/18px var(--ui-font);margin-top:10px}
#dom-ui-root #loot-search-channel{bottom:70px;width:161px}
#dom-ui-root .channel-track{height:5px;background:#061116;outline:1px solid #d2b57980}
#dom-ui-root .channel-fill{background:var(--gold);box-shadow:0 0 8px #eb9b32}
#dom-ui-root .prompt-action{color:var(--ivory)}
#dom-ui-root #rift-encounter-log{bottom:92px}
.field-reticle{position:absolute;top:318px;left:478px;width:4px;height:4px;background:#fff5c9;box-shadow:0 0 3px #000;rotate:45deg}
.field-reticle::before{position:absolute;content:"";inset:-7px;border:1px solid #f4e3bbab;border-radius:50%;border-inline-color:transparent;filter:drop-shadow(0 0 1px #000)}
#dom-ui-root:has(#toast-inline-queue .toast-inline) [data-crystal] .field-help{visibility:hidden}
#dom-ui-root:has([data-crystal]) #toast-inline-queue .toast-inline{padding:5px 28px;font:600 13px/20px var(--ui-font);background:linear-gradient(90deg,transparent,#071014e8 12% 88%,transparent);text-shadow:0 1px 3px #000}
.field-help:not(:empty){position:absolute;top:116px;left:50%;translate:-50% 0;padding:8px 38px;color:var(--ivory);font:600 13px/21px var(--ui-title);text-shadow:0 1px 4px #000;letter-spacing:.6px;white-space:nowrap;background:var(--hair) top/100% 1px no-repeat,linear-gradient(90deg,transparent,#071014d1 12% 88%,transparent)}
[data-crystal-affliction]{top:165px!important;left:21px!important;color:#ff967c;background:linear-gradient(90deg,#1e100feb,#101617da 81%,transparent)!important}
[data-crystal-affliction] strong{font:600 16px/25px var(--ui-title)!important}
[data-crystal-affliction] strong::before{content:"";display:inline-block;width:8px;height:8px;rotate:45deg;border:1px solid currentColor;margin-right:10px}
@keyframes field-rise{from{opacity:0;translate:0 4px}to{opacity:1;translate:0 0}}
@media(prefers-reduced-motion:reduce){#dom-ui-root *,#dom-ui-root *::after,#dom-ui-root *::before{transition-duration:0s!important;animation-duration:.001ms!important;animation-iteration-count:1!important}}
#dom-ui-root #rift-hud-burden{position:relative;overflow:visible}
#dom-ui-root .rift-assimilation-label{color:var(--ivory);font:12px/18px var(--ui-font)}
`;
