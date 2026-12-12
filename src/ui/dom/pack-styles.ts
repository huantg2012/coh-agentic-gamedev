import { stencil } from './journal-styles';

/** One set of item lanes for the ledger, loadout and field exchange. */
export const packStyles = `
#dom-ui-root #inventory-panel.game-panel{left:74px;top:43px;width:812px;height:554px;gap:8px;padding:24px 30px 17px}
#dom-ui-root #inventory-panel.is-prepare{left:303px;top:49px;width:639px;height:542px;padding-inline:26px}
#dom-ui-root #inventory-panel .inventory-header{margin:0;height:46px}
#dom-ui-root #inventory-panel .inventory-context{color:var(--sea);white-space:nowrap;font:12px/20px var(--ui-font)}
#dom-ui-root #inventory-panel :is(.inventory-close,.inventory-prepare-back){color:var(--fog)!important;font-size:12px!important}
#dom-ui-root #inventory-panel :is(.inventory-close,.inventory-prepare-back):hover{color:var(--gold)!important}
#dom-ui-root #inventory-panel .inventory-weight{color:var(--ivory);font:13px/20px var(--ui-mono)}
#dom-ui-root #inventory-panel .inventory-weight.is-over{color:var(--rust)}
#dom-ui-root #inventory-panel.is-prepare .inventory-prepare-viewport{inset:83px 26px 88px}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-choice{inset:10px 0 auto;grid-template-columns:172px 1fr;gap:24px;height:286px;align-items:center}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-options{gap:10px;padding:0}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-option{
 --risk:var(--sea);display:flex;align-items:center;gap:13px;height:73px;font:600 17px/26px var(--ui-title)!important;
 letter-spacing:1px;background:#06111495!important;padding:6px 12px!important;border:1px solid #ccc29b30!important;color:var(--fog)!important
}
#dom-ui-root #inventory-panel.is-prepare [data-departure-grade=medium]{--risk:var(--gold)}
#dom-ui-root #inventory-panel.is-prepare [data-departure-grade=severe]{--risk:var(--rust)}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-option:is(:hover,[aria-pressed=true]){color:var(--ivory)!important;background:linear-gradient(90deg,color-mix(in srgb,var(--risk) 16%,transparent),transparent)!important;border-color:var(--risk)!important}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-option[aria-pressed=true]::before{position:absolute;content:"";top:32px;left:-5px;rotate:45deg;width:8px;height:8px;background:var(--risk);box-shadow:0 0 8px var(--risk)}
#dom-ui-root .inventory-grade-option .grade-sign{width:47px;height:47px;color:var(--risk);flex:none}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-facts{border-left:1px solid var(--line);padding-left:23px;height:268px;display:flex;flex-direction:column;gap:15px;justify-content:center}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-fact{position:static;width:auto}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-fact-label{color:var(--gold);font:13px/21px var(--ui-font);letter-spacing:2px;margin:0 0 5px}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-fact p{font:13px/22px var(--ui-font);color:var(--ui-text);margin-top:0}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-choice .inventory-grade-risk{font:600 22px/28px var(--ui-title);color:var(--sea);margin-bottom:6px}
#inventory-panel.is-prepare:has([data-departure-grade=severe][aria-pressed=true]) .inventory-grade-choice .inventory-grade-risk{color:var(--rust)!important}
#inventory-panel.is-prepare:has([data-departure-grade=medium][aria-pressed=true]) .inventory-grade-choice .inventory-grade-risk{color:var(--gold)!important}
#dom-ui-root #inventory-panel.is-prepare .inventory-grade-resources .inventory-grade-reward{color:var(--ivory)}
#dom-ui-root #inventory-panel.is-prepare .inventory-prepare-narration{inset:auto 0 8px;text-align:center;color:var(--ivory);font:600 15px/25px var(--ui-title);letter-spacing:1px;padding:8px 0 0;border-top:1px dotted var(--line)}
#dom-ui-root #inventory-panel.is-prepare .inventory-bottom{inset:auto 26px 17px;border-top:1px solid var(--line)}
#dom-ui-root #inventory-panel .inventory-primary{padding:5px 13px!important;border:1px solid #d4af7194!important;background:#c58b3722!important;font:600 15px/22px var(--ui-title)!important;color:var(--gold)!important;letter-spacing:1px}
#dom-ui-root #inventory-panel .inventory-primary small{font:11px/18px var(--ui-mono);letter-spacing:0;color:inherit}
#dom-ui-root #inventory-panel .inventory-primary:hover:not(:disabled){color:var(--ivory)!important;background:#d4a75a42!important}
#dom-ui-root #inventory-panel .inventory-primary:disabled{color:var(--dim)!important;border-color:#84979466!important;background:none!important}
#dom-ui-root #inventory-panel .inventory-key-help{font-size:11px;color:var(--fog)}
#dom-ui-root #inventory-panel .inventory-message{font-size:12px;line-height:18px;color:var(--gold)}
#dom-ui-root #inventory-panel.is-prepare .inventory-equipment{height:74px;gap:7px}
#dom-ui-root #inventory-panel.is-prepare .inventory-slot{padding:8px 3px 6px 35px!important;border:1px solid #b59a6647!important;background:#040c0f7d!important}
#dom-ui-root #inventory-panel.is-prepare .inventory-slot:is(:hover,.is-looking){background:var(--selected)!important;border-color:var(--gold)!important}
#dom-ui-root #inventory-panel.is-prepare .inventory-slot-label{color:var(--gold);font:12px/18px var(--ui-font)}
#dom-ui-root #inventory-panel.is-prepare .inventory-slot-name{color:var(--ivory)}
#dom-ui-root #inventory-panel.is-prepare .inventory-slot-uses{color:var(--fog);font-size:11px}
#dom-ui-root #inventory-panel.is-prepare .inventory-slot .inventory-slot-icon{left:6px;top:24px}
#dom-ui-root #inventory-panel .inventory-slot-icon:empty::after{content:"";position:absolute;inset:6px;rotate:45deg;border:1px solid var(--line)}
#dom-ui-root #inventory-panel .inventory-filters{height:32px;border-bottom:1px solid var(--line);gap:16px;align-items:center}
#dom-ui-root #inventory-panel .inventory-filter{font-size:12px!important;letter-spacing:.5px;color:var(--fog)!important;padding:4px 1px!important}
#dom-ui-root #inventory-panel .inventory-filter:is(:hover,.is-current){color:var(--gold)!important;border-bottom:1px solid var(--gold)!important}
#dom-ui-root #inventory-panel .inventory-sort{color:var(--fog)!important;font:12px/20px var(--ui-font)!important;background-color:#0d181b!important}
#dom-ui-root #inventory-panel:not(.is-exchange) .inventory-body{grid-template-columns:minmax(0,1fr) 37%;gap:18px}
#dom-ui-root #inventory-panel :is(.inventory-column-heading,.inventory-column-heading strong,.inventory-position,.inventory-empty,.inventory-detail-hint){font:12px/19px var(--ui-font);color:var(--fog)}
#dom-ui-root #inventory-panel .inventory-list{scrollbar-color:#967c51 #0d181b}
#dom-ui-root #inventory-panel .inventory-item{min-height:51px;background:#04101566!important;border:1px solid #b39a6933!important;padding:3px 7px!important}
#dom-ui-root #inventory-panel .inventory-item.is-looking,#dom-ui-root #inventory-panel .inventory-item:hover{background:var(--selected)!important;border-left:2px solid var(--gold)!important}
#dom-ui-root #inventory-panel .inventory-item.is-picked{box-shadow:inset 0 0 0 1px var(--sea)}
#dom-ui-root #inventory-panel .inventory-item.is-looking::before{display:none}
#dom-ui-root #inventory-panel .inventory-item-name{font:14px/20px var(--ui-font);color:var(--ivory)}
#dom-ui-root #inventory-panel .inventory-item-caption{color:var(--fog);font-size:11px}
#dom-ui-root #inventory-panel .inventory-detail-column{background:linear-gradient(105deg,#90bdac0e,transparent);border-left:1px solid var(--line)}
#dom-ui-root #inventory-panel :is(.inventory-detail,.inventory-detail-column>.inventory-actions){border:none;padding-left:16px}
#dom-ui-root #inventory-panel .inventory-detail h3{font:600 19px/26px var(--ui-title);color:var(--ivory);letter-spacing:1px}
#dom-ui-root #inventory-panel :is(.inventory-detail p,.inventory-stat,.inventory-detail-meta,.inventory-stat span){font:12px/20px var(--ui-font);color:var(--fog)}
#dom-ui-root #inventory-panel :is(.inventory-stat strong,.inventory-detail-uses strong){color:var(--gold)}
#dom-ui-root #inventory-panel .inventory-art{background:radial-gradient(closest-side,#d8b57426,transparent)}
#dom-ui-root #inventory-panel .inventory-action{font:12px/20px var(--ui-font)!important;padding:3px 7px!important;background-color:#cead7412!important;color:var(--gold)!important;border-bottom-color:#d3b07888!important}
#dom-ui-root #inventory-panel .inventory-action:hover{background-color:#c197633b!important}
#dom-ui-root #inventory-panel .inventory-discard{color:var(--rust)!important}
#dom-ui-root #inventory-panel .inventory-action:disabled{color:var(--dim)!important}
#dom-ui-root #inventory-panel.is-rift .inventory-physiology{display:flex;gap:17px;align-items:center;padding:9px 12px 9px;border-block:1px solid var(--line);background:#06101570}
#dom-ui-root #inventory-panel.is-rift .inventory-physiology-title{color:var(--gold);font-size:13px;margin:0;flex:none}
#dom-ui-root #inventory-panel.is-rift .inventory-physiology-facts{display:flex;flex-wrap:wrap;gap:6px 18px}
#dom-ui-root #inventory-panel.is-rift .inventory-physiology-fact dt{color:var(--fog);font-size:12px}
#dom-ui-root #inventory-panel.is-rift .inventory-physiology-value{color:var(--sea)}
#dom-ui-root #inventory-panel .inventory-title{font:600 22px/30px var(--ui-title);letter-spacing:3px}
#dom-ui-root #inventory-panel.is-rift .inventory-empty{display:flex;flex-direction:column;align-items:center;gap:12px;padding:32px 0 12px;background:radial-gradient(ellipse,#b19d7310,transparent 68%)}
#dom-ui-root #inventory-panel.is-rift .inventory-empty::before{content:"";width:54px;height:54px;background:#d3b57d88;mask:${stencil('pack')} center/contain no-repeat}
`;
