/** 960 × 640, the same brass, paper and title face as the pump house journal.
 * Keep these measurements independent of the one-page grade selector. */
const selector = '#dom-ui-root #inventory-panel.is-prepare[data-prepare-view="equipment"]';
const css = `
&{left:21px;top:16px;width:918px;height:608px;padding:12px 25px 12px}
& .inventory-header{height:46px;min-height:46px;margin:0;gap:15px}
& .inventory-title{font:600 22px/26px var(--ui-title);letter-spacing:3px;color:var(--ivory)}
& .inventory-weight{margin-left:auto;display:flex;gap:10px;align-items:center;color:var(--fog);letter-spacing:1px}
& .inventory-weight strong{font:15px/22px var(--ui-mono);color:var(--gold);letter-spacing:0}
& .inventory-weight.is-over strong{color:var(--rust)}
& .inventory-prepare-viewport{inset:67px 25px 75px}
& .inventory-bottom{inset:auto 25px 12px;height:55px;display:grid;grid-template-columns:1fr auto;align-content:center;row-gap:0}
& .inventory-bottom-row{display:contents}
& .inventory-bottom .inventory-message{grid-area:1/1/2/2;margin:3px 0 0;font:12px/20px var(--ui-font);color:var(--gold)}
& .inventory-bottom .inventory-key-help{grid-area:2/1/3/2;margin-left:132px;font:12px/20px var(--ui-font);color:var(--fog)}
& .inventory-bottom .inventory-prepare-back{grid-area:2/1/3/2;justify-self:start;letter-spacing:1px;padding:0!important}
& .inventory-prepare-back::before{content:"‹　";color:var(--gold)}
& .inventory-bottom .inventory-primary{grid-area:1/2/3/3;align-self:center;display:flex;align-items:center;gap:12px;height:39px;padding:0 17px!important}
& .fit-room{position:relative;width:100%;height:100%;display:grid;grid-template-columns:450px minmax(0,1fr);gap:19px;font:13px/21px var(--ui-font);animation:prepare-content-in .16s ease-out}
& .fit-room *{box-sizing:border-box}
& .fit-room [hidden]{display:none!important}
& .fit-room button{position:relative;appearance:none;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font:13px/20px var(--ui-font)!important;background:none!important;color:var(--fog)!important;padding:0!important;border:0!important;margin:0;transition:color .15s,filter .15s,box-shadow .2s}
& .fit-room button:focus-visible{outline:1px solid var(--ivory)!important;outline-offset:2px}
& .fit-room button:hover{color:var(--ivory)!important}
& .fit-room svg{display:block;fill:none;stroke:currentColor;stroke-linejoin:round;stroke-linecap:round;stroke-width:1.35;width:27px;height:27px}
& .fit-room img{display:block;object-fit:contain;filter:drop-shadow(1px 3px 3px #020608cc);pointer-events:none}
& .fit-room [data-rank]{--quality:#a5b1a5}
& .fit-room [data-rank="2"]{--quality:#81c8af}
& .fit-room [data-rank="3"]{--quality:#80b9d8}
& .fit-room [data-rank="4"]{--quality:#edbb6f}
& .fit-body{position:relative;isolation:isolate;min-width:0;overflow:hidden;background:radial-gradient(ellipse 37% 60% at 48% 33%,#48645f89,#223d41ba 56%,#10212644 85%,transparent),radial-gradient(ellipse 28% 6% at 50% 81%,#896c3b40,transparent),linear-gradient(158deg,#0d2227aa,#051319cf 60%,#13282d66);box-shadow:inset 0 0 46px #0005}
& .fit-body::before{position:absolute;content:"";width:231px;height:28px;border:1px solid #af995744;border-radius:50%;left:108px;top:350px;background:radial-gradient(ellipse at center,#000a,#04070688 34%,#9d916426 70%,#a78e492b 71%,transparent 72%);box-shadow:0 0 18px #ba945f22,inset 0 0 0 4px #18252677}
& .fit-body::after{content:"";position:absolute;inset:0;border:1px solid #d4ad6942;pointer-events:none;background:var(--corners);z-index:4}
& .fit-rose{width:350px;height:350px;position:absolute;left:50px;top:19px;color:#c1b1804a}
& .fit-rose svg{width:100%;height:100%;stroke-width:.7px}
& .fit-display{position:absolute;inset:0 0 auto;height:402px;overflow:hidden}
& .fit-display canvas{width:450px;height:402px;cursor:grab;touch-action:none;display:block;position:relative;z-index:1}
& .fit-display canvas:active{cursor:grabbing}
& .fit-display:not([data-ready])::before{content:'正在整装';position:absolute;top:183px;width:100%;text-align:center;font:16px/26px var(--ui-title);letter-spacing:4px;color:var(--fog)}
& .fit-display[data-unavailable]::before{content:'未能载入角色，可继续装配';font-size:12px;letter-spacing:0}
& .fit-sockets{position:absolute;inset:0;pointer-events:none;z-index:2}
& .fit-room .fit-slot{pointer-events:auto;position:absolute;width:81px;flex-direction:column;gap:4px;--quality:#94b5b0}
& .fit-left{left:11px}
& .fit-right{right:11px}
& .fit-mount{width:61px;height:61px;display:grid;place-items:center;position:relative;border:1px solid #95835d80;box-shadow:inset 0 0 9px #0008,0 3px 7px #0004;background:radial-gradient(ellipse,#1b3034,#0b181d 79%)}
& .fit-mount::after{content:"";position:absolute;inset:3px;border:1px solid #ae985031;pointer-events:none}
& .fit-slot::before{content:"";position:absolute;height:1px;width:42px;top:31px;background:linear-gradient(90deg,#bba2669e,#bba2660a)}
& .fit-left::before{left:71px}
& .fit-right::before{right:71px;transform:rotate(180deg)}
& .fit-mount svg{width:31px;height:31px;color:#90aaa5;opacity:.57}
& .fit-mount img{width:49px;height:49px;position:relative;z-index:1}
& .fit-label{display:block;font:600 13px/18px var(--ui-title);letter-spacing:1px;text-shadow:0 2px 3px #000}
& .fit-slot.is-filled .fit-label{color:var(--ivory)}
& .fit-slot.is-filled .fit-mount{border-color:color-mix(in srgb,var(--quality) 68%,#0a151b);background:radial-gradient(ellipse,color-mix(in srgb,var(--quality) 17%,#0c181a),#091416 84%)}
& .fit-slot:is(:hover,[aria-pressed=true]) .fit-mount{border-color:#f7d69a;box-shadow:0 0 0 2px #0e1b1d,0 0 0 3px #c49857a8,0 0 22px #e1b26634,inset 0 0 16px #eac07a31}
& .fit-slot[aria-pressed=true] .fit-mount::before{content:"";width:7px;height:7px;position:absolute;top:26px;rotate:45deg;background:var(--gold);box-shadow:0 0 8px #000}
& .fit-left .fit-mount::before{right:-11px}
& .fit-right .fit-mount::before{left:-11px}
& .fit-slot[aria-pressed=true] .fit-label{color:var(--gold)}
& .fit-knobs{position:absolute;bottom:60px;z-index:3;display:flex;justify-content:center;left:0;right:0;pointer-events:none}
& .fit-room .fit-knobs button{pointer-events:auto;font:12px/17px var(--ui-font)!important;letter-spacing:1px;color:var(--fog)!important;min-width:75px}
& .fit-room .fit-knobs button:hover{color:var(--gold)!important}
& .fit-knobs .fit-zoom::before{content:"";position:absolute;left:0;top:4px;height:10px;border-left:1px solid #90784c99}
& .fit-trial{position:absolute;left:102px;top:14px;z-index:2;color:#f2d090;border-bottom:1px solid #d6a76099;letter-spacing:3px;font:12px/21px var(--ui-title)}
& .fit-status{position:absolute;inset:auto 0 0 0;height:54px;display:grid;grid-template-columns:repeat(4,1fr);background:#09161af2;border-top:1px solid var(--line);align-items:center}
& .fit-status div{display:grid;justify-items:center;gap:1px;position:relative}
& .fit-status div+div::before{content:"";position:absolute;left:0;height:24px;top:6px;border-left:1px solid var(--line)}
& .fit-status span{font:12px/16px var(--ui-font);color:var(--fog);letter-spacing:3px}
& .fit-status b{font:15px/19px var(--ui-mono);color:var(--ivory)}
& .fit-status small{font:11px/16px var(--ui-mono);color:var(--fog)}
& .fit-status .is-up{color:var(--sea)}
& .fit-status .is-down{color:var(--rust)}
& .fit-drawer{min-width:0;display:grid;grid-template-rows:38px 129px minmax(0,1fr) 40px;gap:8px;overflow:hidden}
& .fit-heading{display:flex;align-items:center;gap:10px;color:var(--gold)}
& .fit-heading h3{font:600 19px/26px var(--ui-title);color:var(--ivory);letter-spacing:2px;margin:0}
& .fit-heading small{color:var(--fog);font:12px/20px var(--ui-font);margin-left:auto;letter-spacing:1px}
& .fit-grid{position:relative;display:grid;grid-template-columns:repeat(6,1fr);grid-auto-rows:58px;align-content:start;gap:7px;padding:2px;overflow:auto;scrollbar-width:thin;scrollbar-color:#977f54 #102125}
& .fit-room .fit-choice,& .fit-space{display:grid;place-items:center;min-width:0;position:relative;isolation:isolate;border:1px solid #9ba6a025!important;background:#040d1070!important;box-shadow:inset 0 1px 4px #0006}
& .fit-space::after{content:"";width:4px;height:4px;border:1px solid #8da59929;rotate:45deg}
& .fit-room .fit-choice{border-color:color-mix(in srgb,var(--quality) 38%,#1c2525)!important;background:radial-gradient(ellipse at 45% 70%,color-mix(in srgb,var(--quality) 15%,#0d191e),#061214 97%)!important}
& .fit-choice img{width:48px;height:48px}
& .fit-choice em{background:#2a3536cf;color:var(--sea);position:absolute;right:0;bottom:0;font:11px/15px var(--ui-mono);padding:0 4px}
& .fit-choice::before{position:absolute;bottom:0;content:"";height:2px;width:22px;background:var(--quality);box-shadow:0 0 6px var(--quality)}
& .fit-choice.is-worn::after{content:"✓";font:bold 12px/16px var(--ui-font);color:#0b2326;background:#9ad6b5;position:absolute;top:0;right:0;width:18px;height:16px;text-shadow:none;clip-path:polygon(0 0,100% 0,100% 100%,24% 100%)}
& .fit-room .fit-choice:is(:hover,[aria-pressed=true]){border-color:var(--gold)!important;box-shadow:inset 0 0 14px #c69b5755,0 0 0 1px #d3af6b8f}
& .fit-facts{min-height:0;overflow:auto;padding:12px 2px 2px;border-top:1px solid var(--line);scrollbar-width:thin}
& .fit-identity{display:flex;align-items:center;gap:14px;background:linear-gradient(90deg,#d0af6811,transparent);padding:3px 6px;margin-bottom:8px}
& .fit-identity img{width:56px;height:56px}
& .fit-identity h4,& .fit-empty h4{margin:0;font:600 18px/25px var(--ui-title);color:var(--quality,var(--ivory));letter-spacing:1px}
& .fit-identity span{display:block;white-space:nowrap;font-size:12px;color:var(--fog);margin-top:3px}
& .fit-identity em{font:12px/20px var(--ui-font);color:var(--sea);margin-left:auto;white-space:nowrap}
& .fit-numbers{display:grid;grid-template-columns:1fr 1fr;column-gap:18px;row-gap:5px;padding:4px 0}
& .fit-numbers div{display:flex;gap:4px;align-items:center;color:var(--fog);font:12px/20px var(--ui-font)}
& .fit-numbers span{margin-right:auto}
& .fit-numbers b{color:var(--ivory);font:13px/20px var(--ui-mono);white-space:nowrap}
& .fit-numbers del{font:12px/20px var(--ui-mono);text-decoration:none;color:var(--dim)}
& .fit-facts p{color:var(--ui-text);font:13px/22px var(--ui-font);margin:6px 0 0}
& .fit-facts p.fit-note{color:var(--sea)}
& .fit-empty{display:grid;justify-items:center;align-content:center;height:100%;padding:0 19px;text-align:center}
& .fit-empty svg{color:var(--gold);opacity:.55;width:50px;height:50px;margin-bottom:12px}
& .fit-empty p{color:var(--fog)}
& .fit-actions{display:flex;align-items:center;gap:15px;justify-content:flex-end}
& .fit-instead{font:12px/18px var(--ui-font);color:var(--fog);margin-right:auto}
& .fit-room .fit-actions button{height:33px;letter-spacing:2px;padding:0 12px!important}
& .fit-room .fit-actions button.fit-remove{border:1px solid var(--line)!important;color:var(--ivory)!important}
& .fit-room .fit-actions button.fit-apply{min-width:96px;color:#1d201c!important;font:600 16px/24px var(--ui-title)!important;background:linear-gradient(165deg,#f1d9a0,#be9058)!important;text-shadow:0 1px 1px #fffecc52}
& .fit-room .fit-actions button:hover{color:var(--gold)!important}
& .fit-room .fit-actions button.fit-apply:hover{filter:brightness(1.12)}

`;

export function ensureOutfitStyles() {
  if (document.getElementById('outfit-styles')) return;
  const tag = document.createElement('style');
  tag.id = 'outfit-styles';
  tag.textContent = css.replace(/&/g, selector);
  document.head.append(tag);
}
