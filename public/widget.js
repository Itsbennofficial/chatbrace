"use strict";(()=>{var et=p=>{throw TypeError(p)};var V=(p,t,i)=>t.has(p)||et("Cannot "+i);var e=(p,t,i)=>(V(p,t,"read from private field"),i?i.call(p):t.get(p)),c=(p,t,i)=>t.has(p)?et("Cannot add the same private member more than once"):t instanceof WeakSet?t.add(p):t.set(p,i),d=(p,t,i,n)=>(V(p,t,"write to private field"),n?n.call(p,i):t.set(p,i),i),s=(p,t,i)=>(V(p,t,"access private method"),i);var dt={mono:'ui-monospace,"SF Mono",Menlo,monospace',sans:"ui-sans-serif,system-ui,-apple-system,sans-serif",serif:'ui-serif,Georgia,"Times New Roman",serif'},ct={calm:"cubic-bezier(.16,1,.3,1)",snappy:"cubic-bezier(.25,1,.5,1)",spring:"cubic-bezier(.34,1.56,.64,1)"},it=(p,t)=>p==="none"?"none":p==="soft"?"0 24px 60px -18px rgba(0,0,0,.45),0 8px 20px -10px rgba(0,0,0,.3)":p==="hard"?"0 30px 70px -14px rgba(0,0,0,.6),0 10px 24px -10px rgba(0,0,0,.4)":`0 24px 60px -18px rgba(0,0,0,.5),0 0 48px -14px ${t}66`,nt="http://www.w3.org/2000/svg",E=(p,t="",i=!1)=>{let n=document.createElementNS(nt,"svg");n.setAttribute("viewBox","0 0 24 24"),n.setAttribute("aria-hidden","true"),t&&n.setAttribute("class",t);let o=document.createElementNS(nt,"path");return o.setAttribute("d",p),o.setAttribute("fill",i?"currentColor":"none"),i||(o.setAttribute("stroke","currentColor"),o.setAttribute("stroke-width","2"),o.setAttribute("stroke-linecap","round"),o.setAttribute("stroke-linejoin","round")),n.appendChild(o),n},T={chat:"M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z",close:"M18 6 6 18M6 6l12 12",down:"m6 9 6 6 6-6",send:"M12 19V5m-7 7 7-7 7 7",fresh:"M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5",spark:"M12 2.5l2.2 6.3 6.3 2.2-6.3 2.2L12 19.5l-2.2-6.3-6.3-2.2 6.3-2.2zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"},r=(p,t={},i)=>{let n=document.createElement(p);for(let o in t)n.setAttribute(o,t[o]);return i!=null&&(n.textContent=i),n},B,k,C,P,M,z,A,m,j,v,w,N,L,$,O,D,U,a,at,ot,G,st,_,X,rt,q,lt,Y,F,S,Q,K,I,pt,Z,W=class{constructor(t,i,n){c(this,a);c(this,B);c(this,k);c(this,C);c(this,P);c(this,M,!1);c(this,z,!1);c(this,A,null);c(this,m,[]);c(this,j);c(this,v);c(this,w);c(this,N);c(this,L);c(this,$,null);c(this,O,null);c(this,D,null);c(this,U);c(this,_,()=>{});d(this,C,t),d(this,P,i),d(this,U,n)}async boot(){try{let t=await fetch(`${e(this,P)}/api/widget/config?key=${encodeURIComponent(e(this,C))}`);if(!t.ok)return;d(this,k,await t.json())}catch{return}d(this,B,e(this,U).attachShadow({mode:"open"})),e(this,B).appendChild(s(this,a,at).call(this)),s(this,a,ot).call(this)}};B=new WeakMap,k=new WeakMap,C=new WeakMap,P=new WeakMap,M=new WeakMap,z=new WeakMap,A=new WeakMap,m=new WeakMap,j=new WeakMap,v=new WeakMap,w=new WeakMap,N=new WeakMap,L=new WeakMap,$=new WeakMap,O=new WeakMap,D=new WeakMap,U=new WeakMap,a=new WeakSet,at=function(){let t=e(this,k).tokens,i=r("style"),n=e(this,k).position==="left"?"left":"right",o=t.bubbleRadius>14;return i.textContent=`
:host{all:initial}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
.w{
  --bg:${t.bg};--sf:${t.surface};--bd:${t.border};--tx:${t.text};--mu:${t.muted};
  --ac:${t.accent};--a2:${t.accent2||t.accent};--oa:${t.onAccent};--bb:${t.botBg};--bt:${t.botText};
  --r:${t.radius}px;--br:${t.bubbleRadius}px;--e:${ct[t.motion]};
  /* tints: plain values first, for browsers without color-mix */
  --ta:var(--sf);--tb:var(--bd);--gl:transparent;--tl:transparent;
  --g:linear-gradient(135deg,var(--a2),var(--ac));
  font-family:${dt[t.font]};font-size:14px;line-height:1.5;
  -webkit-font-smoothing:antialiased;color:var(--tx);
  font-style:normal;font-weight:400;letter-spacing:normal;text-transform:none;
  direction:ltr;text-align:left;
}
@supports(color:color-mix(in srgb,red,blue)){.w{
  ${t.accent2?"":"--a2:color-mix(in srgb,var(--ac) 70%,#fff);"}
  --ta:color-mix(in srgb,var(--ac) 13%,var(--sf));--tb:color-mix(in srgb,var(--ac) 40%,var(--bd));
  --gl:color-mix(in srgb,var(--ac) 50%,transparent);--tl:color-mix(in srgb,var(--ac) 9%,transparent);
}}
button{font:inherit;color:inherit;background:none;border:none;cursor:pointer}
svg{display:block}
:focus-visible{outline:2px solid var(--ac);outline-offset:2px}

.launch{
  position:fixed;bottom:calc(20px + env(safe-area-inset-bottom,0px));${n}:20px;z-index:2147483000;
  width:60px;height:60px;display:grid;place-items:center;border-radius:${o?"50%":"14px"};
  background:var(--g);color:var(--oa);
  box-shadow:0 12px 28px -8px var(--gl),0 6px 16px -6px rgba(0,0,0,.45);
  transition:transform .25s var(--e);
}
.launch:hover{transform:translateY(-2px) scale(1.05)}
.launch svg{grid-area:1/1;width:27px;height:27px;transition:transform .3s var(--e),opacity .2s}
.launch .ix{opacity:0;transform:rotate(-90deg) scale(.5)}
.open .launch .ic{opacity:0;transform:rotate(90deg) scale(.5)}
.open .launch .ix{opacity:1;transform:none}
/* three quiet rings on arrival, then nothing: it says "here", it does not nag */
.launch::after{content:"";position:absolute;inset:0;border-radius:inherit;border:2px solid var(--ac);opacity:0;pointer-events:none;animation:ring 2.2s ease-out 1.2s 3}
.open .launch::after{animation:none}

.tease{
  position:fixed;bottom:calc(92px + env(safe-area-inset-bottom,0px));${n}:20px;z-index:2147483000;
  max-width:min(270px,calc(100vw - 40px));display:flex;align-items:flex-start;
  border-radius:18px;border-bottom-${n}-radius:6px;background:var(--sf);border:1px solid var(--bd);
  box-shadow:0 18px 40px -16px rgba(0,0,0,.55);animation:in .45s var(--e) both;
}
.tease[hidden]{display:none}
.tease .tt{padding:12px 4px 12px 14px;font-size:13.5px;line-height:1.45;color:var(--tx);text-align:left;
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.tease .tx{flex:0 0 auto;width:30px;height:30px;margin:4px 4px 0 0;display:grid;place-items:center;color:var(--mu);border-radius:50%}
.tease .tx svg{width:13px;height:13px}

.panel{background:var(--bg);border:1px solid var(--bd);display:flex;flex-direction:column;overflow:hidden}
.panel[hidden]{display:none!important}
.panel:focus{outline:none}

/* bubble \u2014 floating card above the launcher */
.l-bubble .panel{
  position:fixed;bottom:calc(92px + env(safe-area-inset-bottom,0px));${n}:20px;z-index:2147483000;
  width:min(400px,calc(100vw - 32px));height:min(640px,calc(var(--vh,100vh) - 116px));
  border-radius:var(--r);box-shadow:${it(t.shadow,t.accent)};
  transform-origin:bottom ${n};animation:in .32s var(--e) both;
}
/* sheet \u2014 full viewport, phone first */
.l-sheet .panel{
  position:fixed;inset:0;z-index:2147483000;border:none;
  border-radius:var(--r) var(--r) 0 0;
  height:100dvh;                                  /* not 100vh: browser chrome */
  padding-bottom:env(safe-area-inset-bottom,0px); /* clear the home indicator */
  animation:up .3s var(--e) both;
}
/* panel \u2014 docked column, never covers the page */
.l-panel .panel{
  position:fixed;top:0;bottom:0;${n}:0;z-index:2147483000;
  width:min(420px,100vw);border-radius:0;
  box-shadow:${it("hard",t.accent)};
  animation:slide .3s var(--e) both;
}
@media(max-width:640px){
  /* a 420px panel on a 360px phone is a sheet with extra steps */
  .l-panel .panel{width:100vw;inset:0;animation:up .3s var(--e) both}
}
@media(max-width:480px){
  /* on a phone the card takes the screen, and its own close button replaces the launcher */
  .l-bubble .panel{left:8px;right:8px;width:auto;bottom:8px;height:calc(var(--vh,100vh) - 16px)}
  .open .launch{display:none}
}
/* inline \u2014 in the document flow. No fixed positioning, so no z-index ever */
.l-inline .panel{position:relative;width:100%;height:520px;border-radius:var(--r)}

/* on-screen keyboard: fit what is left (see fit() in #render) */
.kb .launch,.kb .tease{display:none}
.kb.l-bubble .panel{top:auto;bottom:calc(var(--kb) + 8px);height:calc(var(--vh) - 16px);max-height:640px}
.kb.l-sheet .panel,.kb.l-panel .panel{top:var(--vt);bottom:auto;height:var(--vh);padding-bottom:0}

.head{position:relative;display:flex;align-items:center;gap:12px;padding:16px 12px 16px 16px;flex:0 0 auto;overflow:hidden;
  background:var(--sf);background:linear-gradient(135deg,var(--ta),var(--sf) 72%);border-bottom:1px solid var(--bd)}
.head::before{content:"";position:absolute;width:190px;height:190px;${n==="right"?"left":"right"}:-70px;top:-120px;border-radius:50%;background:var(--gl);filter:blur(46px);opacity:.55;pointer-events:none}
.head>*{position:relative}
.av{flex:0 0 auto;width:42px;height:42px;display:grid;place-items:center;border-radius:${o?"50%":"10px"};background:var(--g);color:var(--oa);box-shadow:0 8px 18px -8px var(--gl)}
.av svg{width:22px;height:22px}
.av::after{content:"";position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border-radius:50%;background:#22c55e;border:2.5px solid var(--sf)}
.id{flex:1;min-width:0}
.nm{display:block;font-size:15.5px;font-weight:650;letter-spacing:-.01em;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ai{display:block;font-size:11.5px;color:var(--mu);margin-top:1px}
.hb{flex:0 0 auto;width:34px;height:34px;display:grid;place-items:center;border-radius:10px;color:var(--mu);transition:background .15s,color .15s}
.hb:hover{background:var(--bd);color:var(--tx)}
.hb svg{width:17px;height:17px}

.log{flex:1 1 auto;overflow-y:auto;padding:18px 14px 8px;display:flex;flex-direction:column;gap:14px;overscroll-behavior:contain;
  background:radial-gradient(110% 55% at ${n==="right"?"100%":"0"} 0,var(--tl),transparent 62%);
  scrollbar-width:thin;scrollbar-color:var(--bd) transparent}
.row{display:flex;gap:8px;align-items:flex-start;animation:msg .35s var(--e) both}
.row.r-me{justify-content:flex-end}
.mav{flex:0 0 auto;width:28px;height:28px;display:grid;place-items:center;border-radius:${o?"50%":"7px"};background:var(--g);color:var(--oa)}
.mav svg{width:15px;height:15px}
.col{display:flex;flex-direction:column;gap:4px;min-width:0;max-width:84%}
.r-me .col{align-items:flex-end}
.m{padding:10px 14px;font-size:14px;line-height:1.52;border-radius:var(--br);white-space:pre-wrap;overflow-wrap:anywhere}
.m:empty{display:none}
.me{background:var(--ac);color:var(--oa);border-bottom-right-radius:5px}
.bot{background:var(--bb);color:var(--bt);border:1px solid var(--bd);border-top-left-radius:5px}
.m a{color:inherit;text-decoration:underline;text-underline-offset:2px;word-break:break-all}
.tm{font-size:10.5px;color:var(--mu);padding:0 4px}
.typ{display:flex;gap:5px;padding:14px;border-radius:var(--br);border-top-left-radius:5px;background:var(--bb);border:1px solid var(--bd)}
.typ i{width:6px;height:6px;border-radius:50%;background:var(--mu);animation:dot 1.3s var(--e) infinite}
.typ i:nth-child(2){animation-delay:.16s}.typ i:nth-child(3){animation-delay:.32s}
.chips{display:flex;flex-wrap:wrap;gap:8px;padding-left:36px;animation:msg .4s var(--e) .12s both}
.chip{padding:8px 14px;border-radius:999px;border:1px solid var(--tb);background:var(--ta);color:var(--tx);font-size:13px;line-height:1.3;text-align:left;transition:transform .15s var(--e),border-color .15s}
.chip:hover{border-color:var(--ac);transform:translateY(-1px)}

form{flex:0 0 auto;padding:8px 12px 12px;background:var(--bg)}
.box{display:flex;align-items:center;gap:6px;padding:5px 5px 5px 16px;border-radius:${o?"999px":"10px"};background:var(--sf);border:1px solid var(--bd);transition:border-color .2s,box-shadow .2s}
.box:focus-within{border-color:var(--ac);box-shadow:0 0 0 4px var(--tl)}
input{flex:1;min-width:0;padding:9px 0;background:none;border:none;outline:none;color:var(--tx);font:inherit;font-size:14px}
input:focus-visible{outline:none}
input::placeholder{color:var(--mu)}
/* under 16px iOS zooms the page on focus */
@media(pointer:coarse){input{font-size:16px}}
.send{flex:0 0 auto;width:38px;height:38px;display:grid;place-items:center;border-radius:${o?"50%":"8px"};background:var(--g);color:var(--oa);transition:transform .15s var(--e),opacity .15s}
.send svg{width:18px;height:18px}
.send:hover{transform:scale(1.07)}
.send[disabled]{opacity:.35;transform:none;cursor:default}
.brand{padding:0 14px 10px;text-align:center;font-size:10.5px;color:var(--mu);background:var(--bg)}
.brand a{color:var(--mu);text-decoration:none}

@keyframes in{from{opacity:0;transform:translateY(14px) scale(.95)}to{opacity:1;transform:none}}
@keyframes up{from{transform:translateY(100%)}to{transform:none}}
@keyframes slide{from{transform:translateX(${n==="right"?"100%":"-100%"})}to{transform:none}}
@keyframes msg{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes dot{0%,60%,100%{opacity:.3;transform:translateY(0)}30%{opacity:1;transform:translateY(-4px)}}
@keyframes ring{0%{opacity:.55;transform:scale(1)}100%{opacity:0;transform:scale(1.75)}}

/* Removed, not shortened. Overshoot is exactly what triggers people. */
@media(prefers-reduced-motion:reduce){
  .panel,.row,.chips,.tease,.typ i,.launch::after{animation:none!important}
  .launch,.launch svg,.chip,.send{transition:none}.launch:hover,.chip:hover,.send:hover{transform:none}
  .log{scroll-behavior:auto}
}`,i},ot=function(){let t=e(this,k),i=t.layout!=="inline",n=d(this,j,r("div",{class:`w l-${t.layout}`}));i&&(d(this,$,r("button",{class:"launch",type:"button","aria-label":`Chat with ${t.name}`,"aria-expanded":"false","aria-haspopup":"dialog"})),e(this,$).append(E(T.chat,"ic"),E(T.down,"ix")),e(this,$).addEventListener("click",()=>s(this,a,K).call(this,!e(this,M))),n.appendChild(e(this,$))),d(this,L,r("div",{class:"panel",role:"dialog","aria-label":`Chat with ${t.name}`,tabindex:"-1"})),i&&(e(this,L).hidden=!0);let o=r("div",{class:"head"}),l=r("span",{class:"av","aria-hidden":"true"});l.appendChild(E(T.spark,"",!0));let b=r("span",{class:"id"});b.append(r("span",{class:"nm"},t.name),r("span",{class:"ai"},"AI assistant \xB7 Online"));let g=r("button",{class:"hb",type:"button","aria-label":"Start a new chat",title:"New chat"});if(g.appendChild(E(T.fresh)),g.addEventListener("click",()=>s(this,a,lt).call(this)),o.append(l,b,g),i){let h=r("button",{class:"hb x",type:"button","aria-label":"Close chat",title:"Close"});h.appendChild(E(T.close)),h.addEventListener("click",()=>s(this,a,K).call(this,!1)),o.appendChild(h)}d(this,v,r("div",{class:"log",role:"log","aria-live":"polite","aria-atomic":"false"}));let H=r("form"),x=r("div",{class:"box"});if(d(this,w,r("input",{type:"text",autocomplete:"off",maxlength:"500",enterkeyhint:"send",placeholder:t.placeholder,"aria-label":"Your message"})),d(this,N,r("button",{class:"send",type:"submit","aria-label":"Send message",disabled:""})),e(this,N).appendChild(E(T.send)),x.append(e(this,w),e(this,N)),H.appendChild(x),e(this,w).addEventListener("input",()=>s(this,a,F).call(this)),H.addEventListener("submit",h=>{h.preventDefault(),s(this,a,Z).call(this,e(this,w).value)}),e(this,L).append(o,e(this,v),H),t.branding){let h=r("div",{class:"brand"}),u=r("a",{href:"https://chatbrace.com",target:"_blank",rel:"noopener"},"Powered by ChatBrace");h.appendChild(u),e(this,L).appendChild(h)}n.appendChild(e(this,L)),e(this,B).appendChild(n);let f=window.visualViewport;if(f&&i){let h=()=>{let u=f.scale>1.01,R=u?0:Math.max(0,window.innerHeight-f.height-f.offsetTop);n.style.setProperty("--vh",(u?window.innerHeight:f.height)+"px"),n.style.setProperty("--vt",(u?0:f.offsetTop)+"px"),n.style.setProperty("--kb",R+"px"),n.classList.toggle("kb",R>120),e(this,M)&&s(this,a,S).call(this)};f.addEventListener("resize",h),f.addEventListener("scroll",h),h()}i||d(this,M,!0);let y=s(this,a,rt).call(this);y&&(d(this,A,y.c),d(this,m,y.m)),s(this,a,G).call(this);let J=!1;try{J=sessionStorage.getItem(s(this,a,X).call(this))==="1"}catch{}J&&i&&innerWidth>480?s(this,a,Q).call(this,!0):i&&!y&&t.greeting&&s(this,a,st).call(this),document.addEventListener("keydown",h=>{h.key==="Escape"&&e(this,M)&&i&&s(this,a,K).call(this,!1)})},G=function(){let t=e(this,k);e(this,v).textContent="",d(this,D,null),t.greeting&&s(this,a,Y).call(this,s(this,a,I).call(this,"assistant"),t.greeting);for(let n of e(this,m))s(this,a,Y).call(this,s(this,a,I).call(this,n.role,n.t),n.content);let i=(t.suggestions||[]).filter(Boolean).slice(0,4);if(!e(this,m).length&&i.length){let n=d(this,D,r("div",{class:"chips"}));for(let o of i){let l=r("button",{class:"chip",type:"button"},o);l.addEventListener("click",()=>s(this,a,Z).call(this,o)),n.appendChild(l)}e(this,v).appendChild(n)}s(this,a,S).call(this)},st=function(){let t="cb:"+e(this,C)+":t";try{if(sessionStorage.getItem(t))return}catch{return}let i=()=>{e(this,O)?.remove(),d(this,O,null);try{sessionStorage.setItem(t,"1")}catch{}};setTimeout(()=>{if(e(this,M)||e(this,m).length)return;let n=d(this,O,r("div",{class:"tease"})),o=r("button",{class:"tt",type:"button"},e(this,k).greeting),l=r("button",{class:"tx",type:"button","aria-label":"Dismiss"});l.appendChild(E(T.close)),o.addEventListener("click",()=>s(this,a,K).call(this,!0)),l.addEventListener("click",i),n.append(o,l),e(this,j).appendChild(n),setTimeout(()=>{e(this,O)===n&&i()},12e3)},2500),d(this,_,i)},_=new WeakMap,X=function(){return"cb:"+e(this,C)+":o"},rt=function(){try{let t="cb:"+e(this,C),i=JSON.parse(localStorage.getItem(t)||"null");if(!i||!Array.isArray(i.m)||!i.m.length)return null;if(!(Date.now()-i.t<864e5))return localStorage.removeItem(t),null;let n=i.m.filter(o=>o&&typeof o.content=="string"&&(o.role==="user"||o.role==="assistant"));return{c:typeof i.c=="string"?i.c:null,m:n}}catch{return null}},q=function(){try{let t="cb:"+e(this,C);e(this,m).length?localStorage.setItem(t,JSON.stringify({c:e(this,A),m:e(this,m).slice(-60),t:Date.now()})):localStorage.removeItem(t)}catch{}},lt=function(){e(this,z)||(d(this,A,null),d(this,m,[]),s(this,a,q).call(this),s(this,a,G).call(this),matchMedia("(pointer:coarse)").matches||e(this,w).focus())},Y=function(t,i){t.textContent="";let n=/https?:\/\/[^\s<>"')\]]+/g,o=0;for(let l=n.exec(i);l;l=n.exec(i)){let b=l[0].replace(/[.,;:!?]+$/,"");if(/["'=]/.test(i.charAt(l.index-1)))continue;t.append(i.slice(o,l.index));let g=r("a",{href:b,rel:"noopener nofollow"},b);try{new URL(b).host!==location.host&&g.setAttribute("target","_blank")}catch{}t.append(g),o=l.index+b.length}t.append(i.slice(o))},F=function(){e(this,N).disabled=e(this,z)||!e(this,w).value.trim()},S=function(){e(this,v).scrollTop=e(this,v).scrollHeight},Q=function(t){d(this,M,t),e(this,L).hidden=!t,e(this,j).classList.toggle("open",t),e(this,$)?.setAttribute("aria-expanded",String(t)),e(this,$)?.setAttribute("aria-label",t?"Close chat":`Chat with ${e(this,k).name}`),t&&(e(this,_).call(this),s(this,a,S).call(this));try{sessionStorage.setItem(s(this,a,X).call(this),t?"1":"0")}catch{}},K=function(t){s(this,a,Q).call(this,t),t?(matchMedia("(pointer:coarse)").matches?e(this,L):e(this,w)).focus():e(this,$)?.focus()},I=function(t,i){let n=t==="user",o=r("div",{class:`row ${n?"r-me":"r-bot"}`}),l=r("div",{class:"col"}),b=r("div",{class:`m ${n?"me":"bot"}`});if(l.appendChild(b),i){let g=new Date(i);l.appendChild(r("span",{class:"tm"},g.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})))}if(!n){let g=r("span",{class:"mav","aria-hidden":"true"});g.appendChild(E(T.spark,"",!0)),o.appendChild(g)}return o.appendChild(l),e(this,v).appendChild(o),s(this,a,S).call(this),b},pt=function(){let t=r("div",{class:"row r-bot"}),i=r("span",{class:"mav","aria-hidden":"true"});i.appendChild(E(T.spark,"",!0));let n=r("div",{class:"typ","aria-label":"Assistant is typing"});return n.append(r("i"),r("i"),r("i")),t.append(i,n),e(this,v).appendChild(t),s(this,a,S).call(this),t},Z=async function(t){let i=t.trim();if(!i||e(this,z))return;d(this,z,!0),e(this,w).value="",s(this,a,F).call(this),e(this,D)?.remove(),d(this,D,null);let n=Date.now();s(this,a,Y).call(this,s(this,a,I).call(this,"user",n),i),e(this,m).push({role:"user",content:i,t:n}),s(this,a,q).call(this);let o=s(this,a,pt).call(this);try{let l=await fetch(`${e(this,P)}/api/widget/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({widgetKey:e(this,C),conversationId:e(this,A),message:i})});if(!l.ok){let y="";try{y=(await l.json()).error||""}catch{}throw new Error(y)}let b=l.body?.getReader();if(!b)throw new Error("no body");let g=new TextDecoder,H="",x=null,f=!1;for(;;){let y=await b.read();if(y.done)break;H+=g.decode(y.value,{stream:!0});let J=H.split(`
`);H=J.pop()||"";for(let h of J){if(!h)continue;let u;try{u=JSON.parse(h)}catch{continue}if(u.conversationId&&d(this,A,u.conversationId),u.type==="delta"&&u.text)x||(o.remove(),x=s(this,a,I).call(this,"assistant",Date.now())),x.textContent=(x.textContent||"")+u.text,s(this,a,S).call(this);else if(u.type==="done"){f=!0,o.remove();let R=u.text||x&&x.textContent||"",tt=Date.now();x||(x=s(this,a,I).call(this,"assistant",tt)),s(this,a,Y).call(this,x,R||"Sorry \u2014 something went wrong."),R&&e(this,m).push({role:"assistant",content:R,t:tt}),s(this,a,q).call(this),s(this,a,S).call(this)}}}if(o.remove(),!f&&!x)throw new Error("empty")}catch(l){o.remove();let b=l instanceof Error&&/moment|domain|active/.test(l.message)?l.message:"";s(this,a,Y).call(this,s(this,a,I).call(this,"assistant"),b||"Sorry \u2014 I couldn't reach the server. Please try again.")}finally{d(this,z,!1),s(this,a,F).call(this)}};(function(){let t=document.currentScript,i=t?.dataset.key??"";if(!i)return;let n=t?.dataset.api??new URL(t?.src??location.href).origin,o=()=>{let l=r("div");l.setAttribute("data-chatbrace",""),document.body.appendChild(l),new W(i,n,l).boot()};document.readyState==="loading"?document.addEventListener("DOMContentLoaded",o,{once:!0}):o()})();})();
