/** A list for current possessions, loose findings and the catalogue. The
 * swappable lanes have a common weight preview, kept outside their scroll. */
export const packStyles = `
#inventory-panel, #inventory-panel * {box-sizing:border-box}
#inventory-panel button,#inventory-panel select {border:0;background:none;border-radius:0;color:inherit;cursor:pointer;font:inherit;padding:0}
#inventory-panel select {color-scheme:dark}
#inventory-panel :is(h2,h3,p,dl,dt,dd) {margin:0}
#inventory-panel button:disabled {cursor:default}
#inventory-panel[tabindex="-1"]:focus {outline:none}
#dom-ui-root:has(#inventory-panel.is-rift) .game-panel-backdrop:not(.pause-menu-backdrop) {
  backdrop-filter:blur(3.5px) saturate(.6);
  background:linear-gradient(90deg,#071013f2 12%,#071013d1 42%,#07101366 74%,#071013b3),
    linear-gradient(0deg,#040a0edb,transparent 48%,#040a0e66);
}
#dom-ui-root #inventory-panel.is-rift {
  position:absolute;inset:0;width:960px;height:640px;z-index:1100;padding:33px 462px 25px 38px;
  background:none;box-shadow:none;border:none;animation:press-arrive .25s var(--ease-out);
}
#inventory-panel:is(.is-rift,.is-catalog) {
  display:flex;flex-direction:column;min-height:0;position:relative;font:500 13px/20px var(--ui-font);
  color:var(--ivory);text-shadow:var(--shadow);scrollbar-color:#98aca95e transparent;scrollbar-width:thin;
}
#dom-ui-root #inventory-panel.is-rift::before,#dom-ui-root #inventory-panel.is-rift::after,
#dom-ui-root #inventory-panel.is-rift .inventory-title::before {display:none}
#dom-ui-root #inventory-panel.is-rift .inventory-header {
  display:flex;align-items:center;flex-wrap:wrap;gap:10px 20px;flex:none;padding:0;border:none;margin:0 0 16px;
}
#dom-ui-root #inventory-panel.is-rift .inventory-title {font:600 32px/44px var(--ui-title);letter-spacing:5px}
#inventory-panel.is-rift .inventory-context {color:var(--sea);font:500 13px/20px var(--ui-title);letter-spacing:1.4px}
#inventory-panel.is-rift .inventory-close {display:flex;gap:10px;align-items:baseline;margin-left:auto;font:600 14px/22px var(--ui-title);letter-spacing:1px;order:1}
.inventory-weight {display:flex;align-items:baseline;gap:9px;order:2;width:100%;white-space:nowrap;color:var(--fog)}
.inventory-weight strong {font:500 20px/28px var(--ui-num);letter-spacing:.65px;color:var(--ivory)}
.inventory-weight.is-over strong {color:var(--rust)}
.inventory-survival {margin-left:auto;letter-spacing:.5px}
.inventory-physiology {display:flex;flex-direction:column;align-items:start;border-block:1px solid var(--line);padding:10px 0 9px}
.inventory-physiology-title {position:absolute;clip-path:inset(50%)}
.inventory-physiology-facts {display:flex;justify-content:space-between;gap:10px;width:100%}
.inventory-physiology-fact {display:flex;flex-direction:column;gap:2px;color:var(--fog);font:12px/19px var(--ui-font)}
.inventory-physiology-fact dd {display:flex;align-items:baseline;gap:6px}
.inventory-physiology-fact[hidden],.inventory-physiology-comparison:empty,.inventory-patrol-note {display:none}
.inventory-physiology:has([data-physiology="patrol"]:not([hidden])) .inventory-patrol-note:not([hidden]) {
  display:block;color:var(--fog);font:12px/18px var(--ui-font);padding-top:4px
}
.inventory-sources:empty {display:none}
#inventory-panel .inventory-sources:not(:empty) {width:100%;max-height:42px;overflow:auto;margin:5px 0 0;color:var(--ivory);font:500 13px/21px var(--ui-font);font-variant-numeric:tabular-nums}
.inventory-affinity:not(:empty) {white-space:pre-line;color:var(--sea);font:500 13px/20px var(--ui-font);padding-top:6px}
.inventory-affinity[data-relation="foreign"] {color:var(--rust)}
.inventory-physiology-value {color:var(--sea);font:500 15px/20px var(--ui-num);font-variant-numeric:tabular-nums;white-space:nowrap}
.inventory-field-gear {display:flex;align-items:center;gap:4px;height:61px;flex:none}
.inventory-field-gear>span,.inventory-field-gear small{white-space:nowrap}
#inventory-panel .inventory-field-gear .inventory-gear{min-width:0;flex:0 1 39px}
.inventory-field-gear .inventory-gear img{max-width:100%}
#inventory-panel .inventory-field-gear .gear-mark {position:absolute;left:-4px;top:-2px;width:17px;height:17px;z-index:1}
.inventory-field-gear>span {letter-spacing:1.3px;color:var(--fog);margin-right:4px}
.inventory-field-gear small {margin-left:auto;color:var(--fog);font-size:12px}
#inventory-panel .inventory-gear {position:relative;height:46px;display:flex;align-items:center}
.inventory-gear img {width:39px;height:39px;object-fit:contain;filter:drop-shadow(0 1px 3px #01090caa);transition:translate .2s}
.inventory-gear:hover img,.inventory-gear[aria-pressed=true] img {translate:0 -2px}
.inventory-gear[aria-pressed=true]::after {content:"";position:absolute;inset:0 -4px;background:url('/assets/print/circle.svg') center/100% 100% no-repeat;animation:press-select .24s var(--ease-out)}
#inventory-panel.is-catalog {width:100%;height:100%;flex:1;padding-right:425px}
.inventory-filters {display:flex;align-items:center;gap:19px;min-height:38px;white-space:nowrap;
  border-bottom:1px solid var(--line);flex:none;color:var(--fog)}
#inventory-panel button.inventory-filter {position:relative;font:500 14px/23px var(--ui-title);letter-spacing:1.25px;min-height:37px;transition:color .2s}
#inventory-panel button.inventory-filter:hover {color:#eef0e9}
#inventory-panel button.inventory-filter.is-current {font-weight:700;color:var(--ivory)}
.inventory-filter.is-current::after {content:"";position:absolute;inset:auto -3px -2px;height:4px;background:#ab6653;
  clip-path:polygon(0 65%,33% 23%,97% 0,100% 62%,31% 100%);animation:press-select .19s var(--ease-out)}
#inventory-panel .inventory-sort {
  font:12px/20px var(--ui-font);color:var(--fog);margin-left:auto;padding:5px 2px;cursor:pointer;
  transition:color .18s
}
#inventory-panel .inventory-sort:is(:hover,:focus-visible) {color:var(--ivory)}
/* Use the native select's top layer so the list never clips its choices. */
@supports (appearance:base-select) and selector(select::picker(select)) {
  #inventory-panel .inventory-sort,#inventory-panel .inventory-sort::picker(select) {appearance:base-select}
  #inventory-panel .inventory-sort {align-items:center;gap:7px}
  .inventory-sort::picker-icon {
    content:"";width:10px;height:6px;background:currentColor;transition:rotate .16s;
    clip-path:polygon(0 0,48% 49%,100% 0,51% 96%)
  }
  .inventory-sort:open::picker-icon {rotate:180deg}
  .inventory-sort::picker(select) {
    color:var(--fog);border:0;border-block:1px solid var(--line);padding:5px 0;min-width:7.6em;
    position-area:bottom span-left;justify-self:end;
    background:linear-gradient(126deg,#223331,#0c171a 86%);box-shadow:0 6px 19px #030809b5;
    font:500 clamp(12px,min(1.46vw,2.19vh),24px)/1.6 var(--ui-title)
  }
  .inventory-sort option {padding:.4em .9em .4em .45em;gap:.6em;cursor:pointer}
  .inventory-sort option:is(:checked,:hover,:focus-visible) {
    background:linear-gradient(90deg,#adc7ba20,transparent);color:var(--ivory)
  }
  .inventory-sort option:focus-visible {
    outline:none;box-shadow:inset 2px 0 var(--sea);background:linear-gradient(90deg,#adc7ba3b,transparent)
  }
  .inventory-sort option::checkmark {
    content:"";width:.7em;height:.6em;background:var(--rust);clip-path:polygon(0 0,95% 45%,0 100%,21% 48%)
  }
}
.inventory-body {display:flex;align-items:stretch;gap:19px;flex:1;min-height:0}
.inventory-list-column {min-width:0;display:flex;flex-direction:column;flex:1}
.inventory-column-heading {display:flex;gap:8px;align-items:baseline;justify-content:space-between;letter-spacing:1px;
  min-height:36px;padding-top:10px;color:var(--fog);font:500 12px/18px var(--ui-font)}
.inventory-column-heading strong {font-weight:500;color:var(--sea);letter-spacing:.3px}
.inventory-list,.inventory-detail {overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#9cadaa80 transparent;min-height:0;flex:1}
.inventory-list {position:relative;overflow-x:hidden;padding-right:5px}
#inventory-panel button.inventory-item {
  position:relative;display:grid;align-items:center;grid-template-columns:51px 1fr auto;gap:12px;
  width:100%;height:58px;white-space:nowrap;text-align:left;padding:0 9px 0 7px;
  background:var(--stroke) bottom / 100% 1px no-repeat;outline-offset:-2px;text-shadow:inherit;
}
.inventory-item::before {content:"";position:absolute;z-index:-1;inset:0;opacity:0;pointer-events:none;
 background:linear-gradient(90deg,#aabcb128,transparent 96%);transition:opacity .18s}
.inventory-item.is-looking::before,.inventory-item:hover::before {opacity:1}
#dom-ui-root .inventory-item.is-looking:focus-visible {outline:none}
.inventory-item.is-looking {color:#e6e9e2}
.inventory-item.is-looking::after {content:"";position:absolute;inset:8px auto 8px 0;width:3px;background:#bb7566;clip-path:polygon(0 0,90% 12%,100% 75%,0 100%)}
.inventory-item-image {display:grid;place-items:center;height:100%;width:100%;position:relative}
.inventory-item-image img {width:46px;height:46px;object-fit:contain;filter:drop-shadow(1px 2px 3px #000b);transition:scale .25s var(--ease-out)}
.inventory-item:hover img {scale:1.085}
.inventory-item-copy {display:flex;min-width:0;flex-direction:column;gap:3px}
.inventory-item-name {font:600 16px/22px var(--ui-title);letter-spacing:1.2px}
.inventory-item-caption {color:#a7b6b1;font:12px/18px var(--ui-font)}
.inventory-item-weight {font:500 15px/22px var(--ui-num)}
.inventory-position {color:var(--dim);font:12px/20px var(--ui-num);text-align:right;margin-top:4px;min-height:20px;letter-spacing:.6px}
.inventory-empty {display:flex;justify-content:center;align-items:center;flex-direction:column;min-height:112px;height:100%;
  color:var(--fog);letter-spacing:1px;gap:12px;font:500 14px/22px var(--ui-title)}
.inventory-empty::before {content:"";width:44px;height:45px;background:url('/assets/print/pack.svg') center / contain no-repeat;opacity:.56}
#inventory-panel.is-exchange button.inventory-item {grid-template-columns:34px 1fr auto;padding:0 4px 0 5px;gap:6px;white-space:normal;height:auto;min-height:66px}
.is-exchange .inventory-item-image img {width:33px;height:36px}
.is-exchange .inventory-item-image {position:relative}
.is-exchange .inventory-item-name {font-size:14px;letter-spacing:.3px;line-height:18px}
.is-exchange .inventory-item-caption {font-size:11.5px;line-height:16px}
.is-exchange .inventory-item-weight {font-size:13px}
.is-exchange .is-picked .inventory-item-image::before {
  position:absolute;content:"";inset:0 -4px;background:url('/assets/print/circle.svg') center / contain no-repeat;
  animation:press-select .17s var(--ease-out)
}
.is-exchange .is-picked .inventory-item-weight {color:var(--sea);font-weight:600}
.is-picked[data-lane=main] .inventory-item-weight::before {content:"−"}
.is-picked[data-lane=nearby] .inventory-item-weight::before {content:"+"}
.inventory-detail-column {
  position:absolute;inset:39px 25px auto auto;width:427px;height:544px;display:flex;flex-direction:column;
  padding:37px 33px 34px 49px;background:url('/assets/print/folio.webp') center/100% 100% no-repeat;
  filter:drop-shadow(-7px 9px 14px #0009);animation:press-folio .35s var(--ease-out);text-shadow:none
}
.is-catalog .inventory-detail-column {inset:0 0 0 auto;height:auto;width:403px;padding:20px 27px 23px 46px}
.inventory-detail {position:relative;padding:0 7px 0 1px;overflow-wrap:anywhere}
.inventory-detail .inventory-art {float:right;display:grid;place-items:center;width:92px;height:95px;margin:0 0 8px 12px;animation:press-arrive .27s var(--ease-out)}
.inventory-art img {height:90px;width:90px;object-fit:contain;filter:drop-shadow(0 4px 4px #01090cab)}
#inventory-panel .inventory-detail h3 {font:600 24px/32px var(--ui-title);letter-spacing:2px;margin:10px 0 5px}
#inventory-panel .inventory-detail h3 .gear-seal {margin-left:9px;vertical-align:3px}
#inventory-panel .inventory-detail h3:has(.gear-seal) {font:600 21px/29px var(--ui-title);letter-spacing:1px}
.inventory-detail-meta {font:500 12px/20px var(--ui-font);color:#b2c3be;min-height:44px}
#inventory-panel .inventory-detail p {font:500 14px/22px var(--ui-title);letter-spacing:.55px;color:#ced6cf;margin:10px 0 13px;clear:both}
.inventory-stat {display:flex;align-items:baseline;justify-content:space-between;gap:15px;clear:both;min-height:31px;
  padding:5px 0 4px;border-top:1px solid #c8d5cb2e;color:var(--fog);font:13px/21px var(--ui-font)}
.inventory-stat strong {font:500 14px/21px var(--ui-num);color:var(--ivory);text-align:right}
.inventory-detail-uses strong,.inventory-comparing {color:var(--sea)}
.inventory-comparing {font:12px/20px var(--ui-font);text-align:right;margin-bottom:5px}
#inventory-panel .inventory-detail .inventory-flaw {color:#d6a38d;margin:5px 0;font:500 13px/20px var(--ui-font);letter-spacing:.15px;text-wrap:balance}
#inventory-panel .inventory-detail .inventory-word {color:#acd4c9;margin:7px 0}
#inventory-panel .inventory-detail .direct-locked {color:var(--fog);font:13px/20px var(--ui-font);margin:6px 0}
.inventory-explanation p{white-space:pre-line}
.inventory-explanation {border-top:1px solid var(--line);margin-top:8px;padding:8px 0}
.inventory-explanation summary {cursor:pointer;color:var(--sea);letter-spacing:1px}
#inventory-panel.is-rift .inventory-explanation summary:focus-visible {outline:1px solid var(--sea);outline-offset:-1px;background:#adc7ba20}
.inventory-detail-hint {font:12px/18px var(--ui-font);align-self:end;color:var(--fog);min-height:18px;padding-top:4px}
.inventory-detail-hint:empty {display:none}
#inventory-panel p.inventory-locked-note {color:var(--sea);font:500 13px/20px var(--ui-font);letter-spacing:.75px;margin-top:15px}
.inventory-detail.is-empty {display:flex;flex-direction:column;align-items:center;justify-content:center;}
.inventory-detail.is-empty::before {content:"";background:url('/assets/print/lantern.svg') center/contain no-repeat;height:70px;width:60px;opacity:.54}
.inventory-detail.is-empty p {max-width:208px;text-align:center}
.inventory-actions {display:flex;gap:4px 14px;align-items:center;flex-wrap:wrap;justify-content:space-between;flex:none;
 border-top:1px solid var(--line);padding-top:8px;margin-top:7px}
.inventory-actions:empty {display:none}
#inventory-panel .inventory-action {min-height:36px;font:600 14px/22px var(--ui-title);color:var(--ivory);letter-spacing:.9px;padding:4px 3px}
#inventory-panel .inventory-action:only-child {margin-left:auto}
#inventory-panel .inventory-action.inventory-discard {position:relative;color:var(--rust)}
.discard-warning {display:none;width:100%;font:500 13px/20px var(--ui-font);color:#eab49f}
.inventory-actions:has(.inventory-discard:is(:focus-visible,:hover,.is-holding)) .discard-warning {display:block}
#inventory-panel .discard-warning + .inventory-discard {margin-left:auto}
#inventory-panel .inventory-action:hover {color:#f1f3ea}
.inventory-discard.is-holding::after {content:"";position:absolute;inset:auto 0 0;height:3px;background:var(--rust);
 transform-origin:left;animation:hold-discard var(--discard-hold-duration) linear both}
@keyframes hold-discard {from{scale:0 1}to{scale:1}}
#inventory-panel:not(.is-prepare) .inventory-bottom {min-height:63px;flex:none;display:flex;flex-direction:column;justify-content:end;gap:7px}
#inventory-panel.is-catalog .inventory-bottom {min-height:38px}
#inventory-panel:not(.is-prepare) .inventory-bottom-row {display:flex;gap:10px;align-items:center;justify-content:space-between;min-height:33px}
#inventory-panel.is-catalog .inventory-bottom-row {display:none}
#inventory-panel:not(.is-prepare) .inventory-message {font:500 13px/20px var(--ui-title);letter-spacing:.55px;color:var(--fog)}
#inventory-panel:not(.is-prepare) .inventory-message:empty {display:none}
#inventory-panel.is-rift .inventory-key-help {font-size:12px;color:var(--fog)}
#inventory-panel.is-rift .inventory-primary {font:600 14px/21px var(--ui-title);letter-spacing:.6px;color:var(--ivory);white-space:nowrap}
#inventory-panel.is-rift button.inventory-primary:disabled {color:var(--fog)}
#inventory-panel.is-exchange .inventory-message.is-over {color:var(--rust)}
#inventory-panel.is-rift :is(.inventory-primary:enabled,.inventory-close):hover {color:#e7f0e6;translate:0 -1px}
`;
