"use strict";(()=>{var S=a=>{throw TypeError(a)};var E=(a,t,n)=>t.has(a)||S("Cannot "+n);var e=(a,t,n)=>(E(a,t,"read from private field"),n?n.call(a):t.get(a)),l=(a,t,n)=>t.has(a)?S("Cannot add the same private member more than once"):t instanceof WeakSet?t.add(a):t.set(a,n),r=(a,t,n,i)=>(E(a,t,"write to private field"),i?i.call(a,n):t.set(a,n),n),p=(a,t,n)=>(E(a,t,"access private method"),n);var O={mono:'ui-monospace,"SF Mono",Menlo,monospace',sans:"ui-sans-serif,system-ui,-apple-system,sans-serif",serif:'ui-serif,Georgia,"Times New Roman",serif'},N={calm:"cubic-bezier(.16,1,.3,1)",snappy:"cubic-bezier(.25,1,.5,1)",spring:"cubic-bezier(.34,1.56,.64,1)"},L=(a,t)=>a==="none"?"none":a==="soft"?"0 8px 24px -8px rgba(0,0,0,.35)":a==="hard"?"0 24px 48px -12px rgba(0,0,0,.55)":`0 8px 24px -8px rgba(0,0,0,.4),0 0 32px -12px ${t}66`,o=(a,t={},n)=>{let i=document.createElement(a);for(let h in t)i.setAttribute(h,t[h]);return n!=null&&(i.textContent=n),i},v,m,y,w,x,k,$,c,g,u,f,T,s,H,R,z,C,A,I,M=class{constructor(t,n,i){l(this,s);l(this,v);l(this,m);l(this,y);l(this,w);l(this,x,!1);l(this,k,!1);l(this,$,null);l(this,c);l(this,g);l(this,u);l(this,f,null);l(this,T);r(this,y,t),r(this,w,n),r(this,T,i)}async boot(){try{let t=await fetch(`${e(this,w)}/api/widget/config?key=${encodeURIComponent(e(this,y))}`);if(!t.ok)return;r(this,m,await t.json())}catch{return}r(this,v,e(this,T).attachShadow({mode:"open"})),e(this,v).appendChild(p(this,s,H).call(this)),p(this,s,R).call(this)}};v=new WeakMap,m=new WeakMap,y=new WeakMap,w=new WeakMap,x=new WeakMap,k=new WeakMap,$=new WeakMap,c=new WeakMap,g=new WeakMap,u=new WeakMap,f=new WeakMap,T=new WeakMap,s=new WeakSet,H=function(){let t=e(this,m).tokens,n=o("style"),i=e(this,m).position==="left"?"left":"right";return n.textContent=`
:host{all:initial}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
.w{
  --bg:${t.bg};--sf:${t.surface};--bd:${t.border};--tx:${t.text};--mu:${t.muted};
  --ac:${t.accent};--oa:${t.onAccent};--bb:${t.botBg};--bt:${t.botText};
  --r:${t.radius}px;--br:${t.bubbleRadius}px;--e:${N[t.motion]};
  font-family:${O[t.font]};font-size:14px;line-height:1.5;
  -webkit-font-smoothing:antialiased;color:var(--tx);
  font-style:normal;font-weight:400;letter-spacing:normal;text-transform:none;
  direction:ltr;text-align:left;
}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
button{font:inherit;color:inherit;background:none;border:none;cursor:pointer}
:focus-visible{outline:2px solid var(--ac);outline-offset:2px}

.launch{
  position:fixed;bottom:24px;${i}:24px;z-index:2147483000;
  display:grid;place-items:center;min-width:52px;height:52px;padding:0 18px;
  border-radius:999px;background:var(--ac);color:var(--oa);
  font-size:14px;font-weight:600;box-shadow:${L(t.shadow,t.accent)};
  transition:transform .2s var(--e);
  padding-bottom:env(safe-area-inset-bottom,0px);
}
.launch:hover{transform:translateY(-2px)}

.panel{background:var(--bg);border:1px solid var(--bd);display:flex;flex-direction:column;overflow:hidden}
.panel[hidden]{display:none!important}

/* bubble \u2014 floating card above the launcher */
.l-bubble .panel{
  position:fixed;bottom:88px;${i}:24px;z-index:2147483000;
  width:min(380px,calc(100vw - 32px));height:min(560px,calc(100vh - 140px));
  border-radius:var(--r);box-shadow:${L(t.shadow,t.accent)};
  animation:in .28s var(--e) both;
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
  position:fixed;top:0;bottom:0;${i}:0;z-index:2147483000;
  width:min(400px,100vw);border-radius:0;
  box-shadow:${L("hard",t.accent)};
  animation:slide .3s var(--e) both;
}
@media(max-width:640px){
  /* a 400px panel on a 360px phone is a sheet with extra steps */
  .l-panel .panel{width:100vw;inset:0;animation:up .3s var(--e) both}
}
/* inline \u2014 in the document flow. No fixed positioning, so no z-index ever */
.l-inline .panel{position:relative;width:100%;height:480px;border-radius:var(--r)}

.head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--sf);border-bottom:1px solid var(--bd);flex:0 0 auto}
.av{width:28px;height:28px;flex:0 0 auto;display:grid;place-items:center;border-radius:${t.bubbleRadius>14?"999px":"6px"};background:var(--ac);color:var(--oa);font-size:12px;font-weight:600}
.nm{font-size:13px;font-weight:600;display:block}
.ai{font-size:11px;color:var(--mu);display:block}
.x{margin-left:auto;padding:4px 8px;color:var(--mu);font-size:20px;line-height:1}

.log{flex:1 1 auto;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}
.m{max-width:88%;padding:8px 11px;font-size:13px;line-height:1.5;border-radius:var(--br);white-space:pre-wrap;word-wrap:break-word;animation:msg .3s var(--e) both}
.me{align-self:flex-end;background:var(--ac);color:var(--oa)}
.bot{align-self:flex-start;background:var(--bb);color:var(--bt)${t.botBg==="transparent"?";border:1px solid var(--bd)":""}}
.typ{align-self:flex-start;display:flex;gap:4px;padding:11px;border-radius:var(--br);background:var(--bb)}
.typ i{width:5px;height:5px;border-radius:999px;background:var(--mu);animation:dot 1.3s var(--e) infinite}
.typ i:nth-child(2){animation-delay:.16s}.typ i:nth-child(3){animation-delay:.32s}

form{display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--sf);border-top:1px solid var(--bd);flex:0 0 auto}
input{flex:1;min-width:0;background:none;border:none;outline:none;color:var(--tx);font:inherit;font-size:13px}
input::placeholder{color:var(--mu)}
.send{width:30px;height:30px;flex:0 0 auto;display:grid;place-items:center;border-radius:${t.bubbleRadius>14?"999px":"6px"};background:var(--ac);color:var(--oa);font-size:15px}
.send[disabled]{opacity:.45;cursor:default}
.brand{padding:6px 14px 10px;text-align:center;font-size:10.5px;color:var(--mu);background:var(--sf)}
.brand a{color:var(--mu);text-decoration:none}

@keyframes in{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}
@keyframes up{from{transform:translateY(100%)}to{transform:none}}
@keyframes slide{from{transform:translateX(${i==="right"?"100%":"-100%"})}to{transform:none}}
@keyframes msg{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes dot{0%,60%,100%{opacity:.25;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}

/* Removed, not shortened. Overshoot is exactly what triggers people. */
@media(prefers-reduced-motion:reduce){
  .panel,.m,.typ i{animation:none!important}
  .launch{transition:none}.launch:hover{transform:none}
  .log{scroll-behavior:auto}
}`,n},R=function(){let t=e(this,m),n=o("div",{class:`w l-${t.layout}`});t.layout!=="inline"&&(r(this,f,o("button",{class:"launch",type:"button","aria-expanded":"false","aria-haspopup":"dialog"},"Chat")),e(this,f).addEventListener("click",()=>p(this,s,z).call(this,!e(this,x))),n.appendChild(e(this,f))),r(this,u,o("div",{class:"panel",role:"dialog","aria-label":`Chat with ${t.name}`})),t.layout!=="inline"&&(e(this,u).hidden=!0);let i=o("div",{class:"head"});if(i.append(o("span",{class:"av","aria-hidden":"true"},t.name.slice(0,1).toUpperCase()),(()=>{let d=o("span");return d.append(o("span",{class:"nm"},t.name),o("span",{class:"ai"},"AI assistant")),d})()),t.layout!=="inline"){let d=o("button",{class:"x",type:"button","aria-label":"Close chat"},"\xD7");d.addEventListener("click",()=>p(this,s,z).call(this,!1)),i.appendChild(d)}r(this,c,o("div",{class:"log",role:"log","aria-live":"polite","aria-atomic":"false"}));let h=o("form");r(this,g,o("input",{type:"text",autocomplete:"off",maxlength:"500",placeholder:t.placeholder,"aria-label":"Your message"}));let b=o("button",{class:"send",type:"submit","aria-label":"Send message"},"\u2191");if(h.append(e(this,g),b),h.addEventListener("submit",d=>{d.preventDefault(),p(this,s,I).call(this,e(this,g).value)}),e(this,u).append(i,e(this,c),h),t.branding){let d=o("div",{class:"brand"}),Y=o("a",{href:"https://chatbrace.com",target:"_blank",rel:"noopener"},"Powered by ChatBrace");d.appendChild(Y),e(this,u).appendChild(d)}n.appendChild(e(this,u)),e(this,v).appendChild(n),t.greeting&&p(this,s,C).call(this,t.greeting,"assistant"),t.layout==="inline"&&r(this,x,!0),document.addEventListener("keydown",d=>{d.key==="Escape"&&e(this,x)&&t.layout!=="inline"&&p(this,s,z).call(this,!1)})},z=function(t){r(this,x,t),e(this,u).hidden=!t,e(this,f)?.setAttribute("aria-expanded",String(t)),t?e(this,g).focus():e(this,f)?.focus()},C=function(t,n){let i=o("div",{class:`m ${n==="user"?"me":"bot"}`},t);return e(this,c).appendChild(i),e(this,c).scrollTop=e(this,c).scrollHeight,i},A=function(){let t=o("div",{class:"typ","aria-label":"Assistant is typing"});return t.append(o("i"),o("i"),o("i")),e(this,c).appendChild(t),e(this,c).scrollTop=e(this,c).scrollHeight,t},I=async function(t){let n=t.trim();if(!n||e(this,k))return;r(this,k,!0),e(this,g).value="",p(this,s,C).call(this,n,"user");let i=p(this,s,A).call(this);try{let b=await(await fetch(`${e(this,w)}/api/widget/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({widgetKey:e(this,y),conversationId:e(this,$),message:n})})).json();i.remove(),r(this,$,b.conversationId??e(this,$)),p(this,s,C).call(this,b.reply??"Sorry \u2014 something went wrong.","assistant")}catch{i.remove(),p(this,s,C).call(this,"Sorry \u2014 I couldn't reach the server. Please try again.","assistant")}finally{r(this,k,!1)}};(function(){let t=document.currentScript,n=t?.dataset.key??"";if(!n)return;let i=t?.dataset.api??new URL(t?.src??location.href).origin,h=()=>{let b=o("div");b.setAttribute("data-chatbrace",""),document.body.appendChild(b),new M(n,i,b).boot()};document.readyState==="loading"?document.addEventListener("DOMContentLoaded",h,{once:!0}):h()})();})();
