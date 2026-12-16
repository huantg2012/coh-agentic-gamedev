import { stencil } from './journal-styles';

/** One set of item lanes for the ledger, loadout and field exchange. */
export const packStyles = `
#dom-ui-root #inventory-panel img[src*="/outfit/icons/"]{image-rendering:auto!important;object-fit:contain}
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
