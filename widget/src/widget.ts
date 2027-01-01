/**
 * ChatBrace embed. Vanilla TS, no framework, no animation library.
 * Budget: 15kb gzipped, asserted in CI. It loads on OTHER people's sites,
 * so bloating their pages would contradict the whole pitch.
 *
 * Only the four LAYOUTS live here. Token sets arrive as small JSON from
 * /api/widget/config, which is what keeps this flat as designs are added.
 */

type Layout = "bubble" | "sheet" | "panel" | "inline";

type Tokens = {
  bg: string; surface: string; border: string; text: string; muted: string;
  accent: string; onAccent: string; botBg: string; botText: string;
  radius: number; bubbleRadius: number; font: "mono" | "sans" | "serif";
  shadow: "none" | "soft" | "hard" | "glow";
  motion: "calm" | "snappy" | "spring";
  /** Optional second colour for the launcher, avatar and send-button gradient. */
  accent2?: string;
};

type Config = {
  name: string;
  layout: Layout;
  tokens: Tokens;
  greeting: string;
  /** Questions offered as one-tap buttons before the first message. */
  suggestions?: string[];
  placeholder: string;
  branding: boolean;
  position: "right" | "left";
};

type Msg = { role: "user" | "assistant"; content: string; t?: number };

/** A visitor's chat is forgotten after a day without a message. */
const TTL = 864e5;

const FONTS = {
  mono: 'ui-monospace,"SF Mono",Menlo,monospace',
  sans: "ui-sans-serif,system-ui,-apple-system,sans-serif",
  serif: 'ui-serif,Georgia,"Times New Roman",serif',
};

const EASE = {
  calm: "cubic-bezier(.16,1,.3,1)",
  snappy: "cubic-bezier(.25,1,.5,1)",
  spring: "cubic-bezier(.34,1.56,.64,1)",
};

const SHADOW = (s: Tokens["shadow"], a: string) =>
  s === "none" ? "none"
  : s === "soft" ? "0 24px 60px -18px rgba(0,0,0,.45),0 8px 20px -10px rgba(0,0,0,.3)"
  : s === "hard" ? "0 30px 70px -14px rgba(0,0,0,.6),0 10px 24px -10px rgba(0,0,0,.4)"
  : `0 24px 60px -18px rgba(0,0,0,.5),0 0 48px -14px ${a}66`;

// Icons are built node by node: nothing in this file ever parses a string as HTML.
const NS = "http://www.w3.org/2000/svg";
const icon = (d: string, cls = "", fill = false) => {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("aria-hidden", "true");
  if (cls) s.setAttribute("class", cls);
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", d);
  p.setAttribute("fill", fill ? "currentColor" : "none");
  if (!fill) {
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
  }
  s.appendChild(p);
  return s;
};
const I = {
  chat: "M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z",
  close: "M18 6 6 18M6 6l12 12",
  down: "m6 9 6 6 6-6",
  send: "M12 19V5m-7 7 7-7 7 7",
  fresh: "M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5",
  spark: "M12 2.5l2.2 6.3 6.3 2.2-6.3 2.2L12 19.5l-2.2-6.3-6.3-2.2 6.3-2.2zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
};

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Record<string, string> = {}, text?: string
) => {
  const n = document.createElement(tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]!);
  if (text != null) n.textContent = text;   // textContent, never innerHTML
  return n;
};

class ChatBrace {
  #root!: ShadowRoot;
  #cfg!: Config;
  #key: string;
  #api: string;
  #open = false;
  #busy = false;
  #conversationId: string | null = null;
  #msgs: Msg[] = [];
  #wrap!: HTMLElement;
  #log!: HTMLElement;
  #input!: HTMLInputElement;
  #send_!: HTMLButtonElement;
  #panel!: HTMLElement;
  #launcher: HTMLElement | null = null;
  #tease: HTMLElement | null = null;
  #chips: HTMLElement | null = null;
  #mount: HTMLElement;

  constructor(key: string, api: string, mount: HTMLElement) {
    this.#key = key;
    this.#api = api;
    this.#mount = mount;
  }

  async boot() {
    try {
      const res = await fetch(`${this.#api}/api/widget/config?key=${encodeURIComponent(this.#key)}`);
      if (!res.ok) return;
      this.#cfg = await res.json();
    } catch { return; }

    // Shadow DOM: host CSS cannot reach in and ours cannot leak out.
    // It does NOT block inherited properties, so every one is reset below.
    this.#root = this.#mount.attachShadow({ mode: "open" });
    this.#root.appendChild(this.#styles());
    this.#render();
  }

  #styles() {
    const t = this.#cfg.tokens;
    const s = el("style");
    const side = this.#cfg.position === "left" ? "left" : "right";
    const round = t.bubbleRadius > 14;
    s.textContent = `
:host{all:initial}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
.w{
  --bg:${t.bg};--sf:${t.surface};--bd:${t.border};--tx:${t.text};--mu:${t.muted};
  --ac:${t.accent};--a2:${t.accent2 || t.accent};--oa:${t.onAccent};--bb:${t.botBg};--bt:${t.botText};
  --r:${t.radius}px;--br:${t.bubbleRadius}px;--e:${EASE[t.motion]};
  /* tints: plain values first, for browsers without color-mix */
  --ta:var(--sf);--tb:var(--bd);--gl:transparent;--tl:transparent;
  --g:linear-gradient(135deg,var(--a2),var(--ac));
  font-family:${FONTS[t.font]};font-size:14px;line-height:1.5;
  -webkit-font-smoothing:antialiased;color:var(--tx);
  font-style:normal;font-weight:400;letter-spacing:normal;text-transform:none;
  direction:ltr;text-align:left;
}
@supports(color:color-mix(in srgb,red,blue)){.w{
  ${t.accent2 ? "" : "--a2:color-mix(in srgb,var(--ac) 70%,#fff);"}
  --ta:color-mix(in srgb,var(--ac) 13%,var(--sf));--tb:color-mix(in srgb,var(--ac) 40%,var(--bd));
  --gl:color-mix(in srgb,var(--ac) 50%,transparent);--tl:color-mix(in srgb,var(--ac) 9%,transparent);
}}
button{font:inherit;color:inherit;background:none;border:none;cursor:pointer}
svg{display:block}
:focus-visible{outline:2px solid var(--ac);outline-offset:2px}

.launch{
  position:fixed;bottom:calc(20px + env(safe-area-inset-bottom,0px));${side}:20px;z-index:2147483000;
  width:60px;height:60px;display:grid;place-items:center;border-radius:${round ? "50%" : "14px"};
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
  position:fixed;bottom:calc(92px + env(safe-area-inset-bottom,0px));${side}:20px;z-index:2147483000;
  max-width:min(270px,calc(100vw - 40px));display:flex;align-items:flex-start;
  border-radius:18px;border-bottom-${side}-radius:6px;background:var(--sf);border:1px solid var(--bd);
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

/* bubble — floating card above the launcher */
.l-bubble .panel{
  position:fixed;bottom:calc(92px + env(safe-area-inset-bottom,0px));${side}:20px;z-index:2147483000;
  width:min(400px,calc(100vw - 32px));height:min(640px,calc(var(--vh,100vh) - 116px));
  border-radius:var(--r);box-shadow:${SHADOW(t.shadow, t.accent)};
  transform-origin:bottom ${side};animation:in .32s var(--e) both;
}
/* sheet — full viewport, phone first */
.l-sheet .panel{
  position:fixed;inset:0;z-index:2147483000;border:none;
  border-radius:var(--r) var(--r) 0 0;
  height:100dvh;                                  /* not 100vh: browser chrome */
  padding-bottom:env(safe-area-inset-bottom,0px); /* clear the home indicator */
  animation:up .3s var(--e) both;
}
/* panel — docked column, never covers the page */
.l-panel .panel{
  position:fixed;top:0;bottom:0;${side}:0;z-index:2147483000;
  width:min(420px,100vw);border-radius:0;
  box-shadow:${SHADOW("hard", t.accent)};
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
/* inline — in the document flow. No fixed positioning, so no z-index ever */
.l-inline .panel{position:relative;width:100%;height:520px;border-radius:var(--r)}

/* on-screen keyboard: fit what is left (see fit() in #render) */
.kb .launch,.kb .tease{display:none}
.kb.l-bubble .panel{top:auto;bottom:calc(var(--kb) + 8px);height:calc(var(--vh) - 16px);max-height:640px}
.kb.l-sheet .panel,.kb.l-panel .panel{top:var(--vt);bottom:auto;height:var(--vh);padding-bottom:0}

.head{position:relative;display:flex;align-items:center;gap:12px;padding:16px 12px 16px 16px;flex:0 0 auto;overflow:hidden;
  background:var(--sf);background:linear-gradient(135deg,var(--ta),var(--sf) 72%);border-bottom:1px solid var(--bd)}
.head::before{content:"";position:absolute;width:190px;height:190px;${side === "right" ? "left" : "right"}:-70px;top:-120px;border-radius:50%;background:var(--gl);filter:blur(46px);opacity:.55;pointer-events:none}
.head>*{position:relative}
.av{flex:0 0 auto;width:42px;height:42px;display:grid;place-items:center;border-radius:${round ? "50%" : "10px"};background:var(--g);color:var(--oa);box-shadow:0 8px 18px -8px var(--gl)}
.av svg{width:22px;height:22px}
.av::after{content:"";position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border-radius:50%;background:#22c55e;border:2.5px solid var(--sf)}
.id{flex:1;min-width:0}
.nm{display:block;font-size:15.5px;font-weight:650;letter-spacing:-.01em;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ai{display:block;font-size:11.5px;color:var(--mu);margin-top:1px}
.hb{flex:0 0 auto;width:34px;height:34px;display:grid;place-items:center;border-radius:10px;color:var(--mu);transition:background .15s,color .15s}
.hb:hover{background:var(--bd);color:var(--tx)}
.hb svg{width:17px;height:17px}

.log{flex:1 1 auto;overflow-y:auto;padding:18px 14px 8px;display:flex;flex-direction:column;gap:14px;overscroll-behavior:contain;
  background:radial-gradient(110% 55% at ${side === "right" ? "100%" : "0"} 0,var(--tl),transparent 62%);
  scrollbar-width:thin;scrollbar-color:var(--bd) transparent}
.row{display:flex;gap:8px;align-items:flex-start;animation:msg .35s var(--e) both}
.row.r-me{justify-content:flex-end}
.mav{flex:0 0 auto;width:28px;height:28px;display:grid;place-items:center;border-radius:${round ? "50%" : "7px"};background:var(--g);color:var(--oa)}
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
.box{display:flex;align-items:center;gap:6px;padding:5px 5px 5px 16px;border-radius:${round ? "999px" : "10px"};background:var(--sf);border:1px solid var(--bd);transition:border-color .2s,box-shadow .2s}
.box:focus-within{border-color:var(--ac);box-shadow:0 0 0 4px var(--tl)}
input{flex:1;min-width:0;padding:9px 0;background:none;border:none;outline:none;color:var(--tx);font:inherit;font-size:14px}
input:focus-visible{outline:none}
input::placeholder{color:var(--mu)}
/* under 16px iOS zooms the page on focus */
@media(pointer:coarse){input{font-size:16px}}
.send{flex:0 0 auto;width:38px;height:38px;display:grid;place-items:center;border-radius:${round ? "50%" : "8px"};background:var(--g);color:var(--oa);transition:transform .15s var(--e),opacity .15s}
.send svg{width:18px;height:18px}
.send:hover{transform:scale(1.07)}
.send[disabled]{opacity:.35;transform:none;cursor:default}
.brand{padding:0 14px 10px;text-align:center;font-size:10.5px;color:var(--mu);background:var(--bg)}
.brand a{color:var(--mu);text-decoration:none}

@keyframes in{from{opacity:0;transform:translateY(14px) scale(.95)}to{opacity:1;transform:none}}
@keyframes up{from{transform:translateY(100%)}to{transform:none}}
@keyframes slide{from{transform:translateX(${side === "right" ? "100%" : "-100%"})}to{transform:none}}
@keyframes msg{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes dot{0%,60%,100%{opacity:.3;transform:translateY(0)}30%{opacity:1;transform:translateY(-4px)}}
@keyframes ring{0%{opacity:.55;transform:scale(1)}100%{opacity:0;transform:scale(1.75)}}

/* Removed, not shortened. Overshoot is exactly what triggers people. */
@media(prefers-reduced-motion:reduce){
  .panel,.row,.chips,.tease,.typ i,.launch::after{animation:none!important}
  .launch,.launch svg,.chip,.send{transition:none}.launch:hover,.chip:hover,.send:hover{transform:none}
  .log{scroll-behavior:auto}
}`;
    return s;
  }

  #render() {
    const c = this.#cfg;
    const floating = c.layout !== "inline";
    const wrap = this.#wrap = el("div", { class: `w l-${c.layout}` });

    if (floating) {
      this.#launcher = el("button", {
        class: "launch", type: "button", "aria-label": `Chat with ${c.name}`,
        "aria-expanded": "false", "aria-haspopup": "dialog",
      });
      this.#launcher.append(icon(I.chat, "ic"), icon(I.down, "ix"));
      this.#launcher.addEventListener("click", () => this.#toggle(!this.#open));
      wrap.appendChild(this.#launcher);
    }

    this.#panel = el("div", {
      class: "panel", role: "dialog", "aria-label": `Chat with ${c.name}`, tabindex: "-1",
    });
    if (floating) this.#panel.hidden = true;

    // Header. The AI line is not optional and not configurable: people
    // must be told they are talking to an AI before the conversation.
    const head = el("div", { class: "head" });
    const av = el("span", { class: "av", "aria-hidden": "true" });
    av.appendChild(icon(I.spark, "", true));
    const id = el("span", { class: "id" });
    id.append(el("span", { class: "nm" }, c.name), el("span", { class: "ai" }, "AI assistant · Online"));
    const fresh = el("button", { class: "hb", type: "button", "aria-label": "Start a new chat", title: "New chat" });
    fresh.appendChild(icon(I.fresh));
    fresh.addEventListener("click", () => this.#reset());
    head.append(av, id, fresh);
    if (floating) {
      const x = el("button", { class: "hb x", type: "button", "aria-label": "Close chat", title: "Close" });
      x.appendChild(icon(I.close));
      x.addEventListener("click", () => this.#toggle(false));
      head.appendChild(x);
    }

    this.#log = el("div", {
      class: "log", role: "log", "aria-live": "polite", "aria-atomic": "false",
    });

    const form = el("form");
    const box = el("div", { class: "box" });
    this.#input = el("input", {
      type: "text", autocomplete: "off", maxlength: "500", enterkeyhint: "send",
      placeholder: c.placeholder, "aria-label": "Your message",
    }) as HTMLInputElement;
    this.#send_ = el("button", { class: "send", type: "submit", "aria-label": "Send message", disabled: "" }) as HTMLButtonElement;
    this.#send_.appendChild(icon(I.send));
    box.append(this.#input, this.#send_);
    form.appendChild(box);
    this.#input.addEventListener("input", () => this.#ready());
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.#send(this.#input.value);
    });

    this.#panel.append(head, this.#log, form);
    if (c.branding) {
      const b = el("div", { class: "brand" });
      const a = el("a", { href: "https://chatbrace.com", target: "_blank", rel: "noopener" }, "Powered by ChatBrace");
      b.appendChild(a);
      this.#panel.appendChild(b);
    }

    wrap.appendChild(this.#panel);
    this.#root.appendChild(wrap);

    // A phone keyboard shrinks what is VISIBLE but not what position:fixed
    // measures against, so a panel sized from the full screen is pushed off
    // the top when the browser scrolls the composer into view. Keep the
    // visible height, its top and the keyboard's height in CSS variables, and
    // let the .kb rules fit the chat to the space that is actually left.
    const vv = window.visualViewport;
    if (vv && floating) {
      const fit = () => {
        // Pinch-zoom shrinks the visual viewport as well. That is not a keyboard.
        const zoomed = vv.scale > 1.01;
        const kb = zoomed ? 0 : Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        wrap.style.setProperty("--vh", (zoomed ? window.innerHeight : vv.height) + "px");
        wrap.style.setProperty("--vt", (zoomed ? 0 : vv.offsetTop) + "px");
        wrap.style.setProperty("--kb", kb + "px");
        // Browser toolbars sliding away are tens of pixels; a keyboard is hundreds.
        wrap.classList.toggle("kb", kb > 120);
        if (this.#open) this.#bottom();
      };
      vv.addEventListener("resize", fit);
      vv.addEventListener("scroll", fit);
      fit();
    }

    if (!floating) this.#open = true;

    // Pick the conversation back up — after a page change, or on a return
    // visit within a day. A chat that forgets everything on each click is no
    // use to someone comparing two pages.
    const kept = this.#load();
    if (kept) {
      this.#conversationId = kept.c;
      this.#msgs = kept.m;
    }
    this.#paint();

    let wasOpen = false;
    try { wasOpen = sessionStorage.getItem(this.#okey()) === "1"; } catch { /* no storage */ }
    // Same tab, mid-conversation: reopen without stealing focus. Not on a
    // phone, where the open chat is the whole screen and would hide the page
    // the visitor just asked to see.
    if (wasOpen && floating && innerWidth > 480) this.#show(true);
    else if (floating && !kept && c.greeting) this.#teaser();

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.#open && floating) this.#toggle(false);
    });
  }

  /** Draw the conversation from scratch: greeting, history, then suggestions. */
  #paint() {
    const c = this.#cfg;
    this.#log.textContent = "";
    this.#chips = null;
    if (c.greeting) this.#fill(this.#add("assistant"), c.greeting);
    for (const m of this.#msgs) this.#fill(this.#add(m.role, m.t), m.content);

    const ideas = (c.suggestions || []).filter(Boolean).slice(0, 4);
    if (!this.#msgs.length && ideas.length) {
      const chips = this.#chips = el("div", { class: "chips" });
      for (const q of ideas) {
        const b = el("button", { class: "chip", type: "button" }, q);
        b.addEventListener("click", () => this.#send(q));
        chips.appendChild(b);
      }
      this.#log.appendChild(chips);
    }
    this.#bottom();
  }

  /** A small speech bubble beside the launcher, once per tab, for a first visit. */
  #teaser() {
    const k = "cb:" + this.#key + ":t";
    try { if (sessionStorage.getItem(k)) return; } catch { return; }
    const done = () => {
      this.#tease?.remove();
      this.#tease = null;
      try { sessionStorage.setItem(k, "1"); } catch { /* no storage */ }
    };
    setTimeout(() => {
      if (this.#open || this.#msgs.length) return;
      const t = this.#tease = el("div", { class: "tease" });
      const open = el("button", { class: "tt", type: "button" }, this.#cfg.greeting);
      const x = el("button", { class: "tx", type: "button", "aria-label": "Dismiss" });
      x.appendChild(icon(I.close));
      open.addEventListener("click", () => this.#toggle(true));
      x.addEventListener("click", done);
      t.append(open, x);
      this.#wrap.appendChild(t);
      // It covers a corner of the page, so it does not stay: one look, then gone.
      setTimeout(() => { if (this.#tease === t) done(); }, 12000);
    }, 2500);
    this.#hideTease = done;
  }
  #hideTease: () => void = () => {};

  #okey() { return "cb:" + this.#key + ":o"; }

  /**
   * The conversation lives in localStorage so a visitor who comes back finds
   * it, and is dropped after a day without a message. It never leaves the
   * browser except as the conversation id the server already issued. Every
   * access is guarded: a host page may have storage blocked.
   */
  #load(): { c: string | null; m: Msg[] } | null {
    try {
      const k = "cb:" + this.#key;
      const v = JSON.parse(localStorage.getItem(k) || "null");
      if (!v || !Array.isArray(v.m) || !v.m.length) return null;
      if (!(Date.now() - v.t < TTL)) { localStorage.removeItem(k); return null; }
      const m = v.m.filter((x: Msg) => x && typeof x.content === "string" && (x.role === "user" || x.role === "assistant"));
      return { c: typeof v.c === "string" ? v.c : null, m };
    } catch { return null; }
  }

  #save() {
    try {
      const k = "cb:" + this.#key;
      if (this.#msgs.length) {
        localStorage.setItem(k, JSON.stringify({ c: this.#conversationId, m: this.#msgs.slice(-60), t: Date.now() }));
      } else localStorage.removeItem(k);
    } catch { /* storage unavailable: the chat still works, it just forgets */ }
  }

  /** "New chat": forget this conversation here and start a clean one. */
  #reset() {
    if (this.#busy) return;
    this.#conversationId = null;
    this.#msgs = [];
    this.#save();
    this.#paint();
    if (!matchMedia("(pointer:coarse)").matches) this.#input.focus();
  }

  /**
   * Put text in a bubble, turning web addresses into links. Built from text
   * nodes and anchors only — never innerHTML — and only http(s) addresses
   * are linked, so an answer cannot smuggle in markup or a javascript: URL.
   */
  #fill(node: HTMLElement, text: string) {
    node.textContent = "";
    const re = /https?:\/\/[^\s<>"')\]]+/g;
    let last = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      // Sentence punctuation right after an address is not part of it.
      const url = m[0].replace(/[.,;:!?]+$/, "");
      // An address inside quotes is part of a code sample (src="..."), and a
      // link in the middle of something the visitor is meant to copy is noise.
      if (/["'=]/.test(text.charAt(m.index - 1))) continue;
      node.append(text.slice(last, m.index));
      const a = el("a", { href: url, rel: "noopener nofollow" }, url);
      try { if (new URL(url).host !== location.host) a.setAttribute("target", "_blank"); } catch { /* leave it */ }
      node.append(a);
      last = m.index + url.length;
    }
    node.append(text.slice(last));
  }

  #ready() {
    this.#send_.disabled = this.#busy || !this.#input.value.trim();
  }

  #bottom() {
    this.#log.scrollTop = this.#log.scrollHeight;
  }

  #show(open: boolean) {
    this.#open = open;
    this.#panel.hidden = !open;
    this.#wrap.classList.toggle("open", open);
    this.#launcher?.setAttribute("aria-expanded", String(open));
    this.#launcher?.setAttribute("aria-label", open ? "Close chat" : `Chat with ${this.#cfg.name}`);
    if (open) { this.#hideTease(); this.#bottom(); }
    try { sessionStorage.setItem(this.#okey(), open ? "1" : "0"); } catch { /* no storage */ }
  }

  #toggle(open: boolean) {
    this.#show(open);
    // On a touch screen, focusing the field would raise the keyboard over
    // the greeting before anyone has read it. Focus the dialog instead.
    if (open) (matchMedia("(pointer:coarse)").matches ? this.#panel : this.#input).focus();
    else this.#launcher?.focus();   // focus must come back to the trigger
  }

  /** Add an empty message row and return its bubble, ready for #fill. */
  #add(role: Msg["role"], at?: number) {
    const me = role === "user";
    const row = el("div", { class: `row ${me ? "r-me" : "r-bot"}` });
    const col = el("div", { class: "col" });
    const m = el("div", { class: `m ${me ? "me" : "bot"}` });
    col.appendChild(m);
    if (at) {
      const d = new Date(at);
      col.appendChild(el("span", { class: "tm" }, d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })));
    }
    if (!me) {
      const a = el("span", { class: "mav", "aria-hidden": "true" });
      a.appendChild(icon(I.spark, "", true));
      row.appendChild(a);
    }
    row.appendChild(col);
    this.#log.appendChild(row);
    this.#bottom();
    return m;
  }

  #typing() {
    const row = el("div", { class: "row r-bot" });
    const a = el("span", { class: "mav", "aria-hidden": "true" });
    a.appendChild(icon(I.spark, "", true));
    const t = el("div", { class: "typ", "aria-label": "Assistant is typing" });
    t.append(el("i"), el("i"), el("i"));
    row.append(a, t);
    this.#log.appendChild(row);
    this.#bottom();
    return row;
  }

  async #send(raw: string) {
    const text = raw.trim();
    if (!text || this.#busy) return;
    this.#busy = true;
    this.#input.value = "";
    this.#ready();
    this.#chips?.remove();
    this.#chips = null;
    const now = Date.now();
    this.#fill(this.#add("user", now), text);
    this.#msgs.push({ role: "user", content: text, t: now });
    this.#save();
    const typing = this.#typing();

    try {
      const res = await fetch(`${this.#api}/api/widget/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          widgetKey: this.#key,
          conversationId: this.#conversationId,
          message: text,
        }),
      });

      // A refusal (rate limit, wrong domain, inactive bot) is one JSON object
      // with a sentence meant for the visitor, not a stream.
      if (!res.ok) {
        let why = "";
        try { why = (await res.json()).error || ""; } catch { /* not JSON */ }
        throw new Error(why);
      }

      // Newline-delimited JSON, so the answer appears as it is written
      // rather than after a silent three-second pause. No parser needed —
      // split on newlines and keep the trailing partial for the next read.
      const reader = res.body?.getReader();
      if (!reader) throw new Error("no body");
      const dec = new TextDecoder();
      let buf = "";
      let bubble: HTMLElement | null = null;
      let finished = false;

      for (;;) {
        // Not destructured: esbuild cannot lower destructuring to the
        // safari14 target this bundle is built for.
        const r = await reader.read();
        if (r.done) break;
        buf += dec.decode(r.value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const l of lines) {
          if (!l) continue;
          let ev: { type?: string; text?: string; conversationId?: string; error?: string };
          try { ev = JSON.parse(l); } catch { continue; }
          if (ev.conversationId) this.#conversationId = ev.conversationId;
          if (ev.type === "delta" && ev.text) {
            if (!bubble) { typing.remove(); bubble = this.#add("assistant", Date.now()); }
            bubble.textContent = (bubble.textContent || "") + ev.text;
            this.#bottom();
          } else if (ev.type === "done") {
            finished = true;
            typing.remove();
            const answer = ev.text || (bubble && bubble.textContent) || "";
            const at = Date.now();
            if (!bubble) bubble = this.#add("assistant", at);
            this.#fill(bubble, answer || "Sorry — something went wrong.");
            if (answer) this.#msgs.push({ role: "assistant", content: answer, t: at });
            this.#save();
            this.#bottom();
          }
        }
      }
      typing.remove();
      if (!finished && !bubble) throw new Error("empty");
    } catch (err) {
      typing.remove();
      const said = err instanceof Error && /moment|domain|active/.test(err.message) ? err.message : "";   // the server's own wording
      this.#fill(this.#add("assistant"), said || "Sorry — I couldn't reach the server. Please try again.");
    } finally {
      this.#busy = false;
      this.#ready();
    }
  }
}

(function init() {
  const script = document.currentScript as HTMLScriptElement | null;
  const key = script?.dataset.key ?? "";
  if (!key) return;
  const api = script?.dataset.api ?? new URL(script?.src ?? location.href).origin;

  const start = () => {
    const mount = el("div");
    mount.setAttribute("data-chatbrace", "");
    document.body.appendChild(mount);
    new ChatBrace(key, api, mount).boot();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else start();
})();
