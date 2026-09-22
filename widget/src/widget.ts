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
};

type Config = {
  name: string;
  layout: Layout;
  tokens: Tokens;
  greeting: string;
  placeholder: string;
  branding: boolean;
  position: "right" | "left";
};

type Msg = { role: "user" | "assistant"; content: string };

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
  : s === "soft" ? "0 8px 24px -8px rgba(0,0,0,.35)"
  : s === "hard" ? "0 24px 48px -12px rgba(0,0,0,.55)"
  : `0 8px 24px -8px rgba(0,0,0,.4),0 0 32px -12px ${a}66`;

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
  #log!: HTMLElement;
  #input!: HTMLInputElement;
  #panel!: HTMLElement;
  #launcher: HTMLElement | null = null;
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
    s.textContent = `
:host{all:initial}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
.w{
  --bg:${t.bg};--sf:${t.surface};--bd:${t.border};--tx:${t.text};--mu:${t.muted};
  --ac:${t.accent};--oa:${t.onAccent};--bb:${t.botBg};--bt:${t.botText};
  --r:${t.radius}px;--br:${t.bubbleRadius}px;--e:${EASE[t.motion]};
  font-family:${FONTS[t.font]};font-size:14px;line-height:1.5;
  -webkit-font-smoothing:antialiased;color:var(--tx);
  font-style:normal;font-weight:400;letter-spacing:normal;text-transform:none;
  direction:ltr;text-align:left;
}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
button{font:inherit;color:inherit;background:none;border:none;cursor:pointer}
:focus-visible{outline:2px solid var(--ac);outline-offset:2px}

.launch{
  position:fixed;bottom:24px;${side}:24px;z-index:2147483000;
  display:grid;place-items:center;min-width:52px;height:52px;padding:0 18px;
  border-radius:999px;background:var(--ac);color:var(--oa);
  font-size:14px;font-weight:600;box-shadow:${SHADOW(t.shadow, t.accent)};
  transition:transform .2s var(--e);
  padding-bottom:env(safe-area-inset-bottom,0px);
}
.launch:hover{transform:translateY(-2px)}

.panel{background:var(--bg);border:1px solid var(--bd);display:flex;flex-direction:column;overflow:hidden}
.panel[hidden]{display:none!important}

/* bubble — floating card above the launcher */
.l-bubble .panel{
  position:fixed;bottom:88px;${side}:24px;z-index:2147483000;
  width:min(380px,calc(100vw - 32px));height:min(560px,calc(100vh - 140px));
  border-radius:var(--r);box-shadow:${SHADOW(t.shadow, t.accent)};
  animation:in .28s var(--e) both;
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
  width:min(400px,100vw);border-radius:0;
  box-shadow:${SHADOW("hard", t.accent)};
  animation:slide .3s var(--e) both;
}
@media(max-width:640px){
  /* a 400px panel on a 360px phone is a sheet with extra steps */
  .l-panel .panel{width:100vw;inset:0;animation:up .3s var(--e) both}
}
/* inline — in the document flow. No fixed positioning, so no z-index ever */
.l-inline .panel{position:relative;width:100%;height:480px;border-radius:var(--r)}

.head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--sf);border-bottom:1px solid var(--bd);flex:0 0 auto}
.av{width:28px;height:28px;flex:0 0 auto;display:grid;place-items:center;border-radius:${t.bubbleRadius > 14 ? "999px" : "6px"};background:var(--ac);color:var(--oa);font-size:12px;font-weight:600}
.nm{font-size:13px;font-weight:600;display:block}
.ai{font-size:11px;color:var(--mu);display:block}
.x{margin-left:auto;padding:4px 8px;color:var(--mu);font-size:20px;line-height:1}

.log{flex:1 1 auto;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}
.m{max-width:88%;padding:8px 11px;font-size:13px;line-height:1.5;border-radius:var(--br);white-space:pre-wrap;word-wrap:break-word;animation:msg .3s var(--e) both}
.me{align-self:flex-end;background:var(--ac);color:var(--oa)}
.bot{align-self:flex-start;background:var(--bb);color:var(--bt)${t.botBg === "transparent" ? ";border:1px solid var(--bd)" : ""}}
.typ{align-self:flex-start;display:flex;gap:4px;padding:11px;border-radius:var(--br);background:var(--bb)}
.typ i{width:5px;height:5px;border-radius:999px;background:var(--mu);animation:dot 1.3s var(--e) infinite}
.typ i:nth-child(2){animation-delay:.16s}.typ i:nth-child(3){animation-delay:.32s}

form{display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--sf);border-top:1px solid var(--bd);flex:0 0 auto}
input{flex:1;min-width:0;background:none;border:none;outline:none;color:var(--tx);font:inherit;font-size:13px}
input::placeholder{color:var(--mu)}
.send{width:30px;height:30px;flex:0 0 auto;display:grid;place-items:center;border-radius:${t.bubbleRadius > 14 ? "999px" : "6px"};background:var(--ac);color:var(--oa);font-size:15px}
.send[disabled]{opacity:.45;cursor:default}
.brand{padding:6px 14px 10px;text-align:center;font-size:10.5px;color:var(--mu);background:var(--sf)}
.brand a{color:var(--mu);text-decoration:none}

@keyframes in{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}
@keyframes up{from{transform:translateY(100%)}to{transform:none}}
@keyframes slide{from{transform:translateX(${side === "right" ? "100%" : "-100%"})}to{transform:none}}
@keyframes msg{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes dot{0%,60%,100%{opacity:.25;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}

/* Removed, not shortened. Overshoot is exactly what triggers people. */
@media(prefers-reduced-motion:reduce){
  .panel,.m,.typ i{animation:none!important}
  .launch{transition:none}.launch:hover{transform:none}
  .log{scroll-behavior:auto}
}`;
    return s;
  }

  #render() {
    const c = this.#cfg;
    const wrap = el("div", { class: `w l-${c.layout}` });

    if (c.layout !== "inline") {
      this.#launcher = el("button", {
        class: "launch", type: "button",
        "aria-expanded": "false", "aria-haspopup": "dialog",
      }, "Chat");
      this.#launcher.addEventListener("click", () => this.#toggle(!this.#open));
      wrap.appendChild(this.#launcher);
    }

    this.#panel = el("div", {
      class: "panel", role: "dialog", "aria-label": `Chat with ${c.name}`,
    });
    if (c.layout !== "inline") this.#panel.hidden = true;

    // Header. The AI line is not optional and not configurable: people
    // must be told they are talking to an AI before the conversation.
    const head = el("div", { class: "head" });
    head.append(
      el("span", { class: "av", "aria-hidden": "true" }, c.name.slice(0, 1).toUpperCase()),
      (() => {
        const s = el("span");
        s.append(el("span", { class: "nm" }, c.name), el("span", { class: "ai" }, "AI assistant"));
        return s;
      })()
    );
    if (c.layout !== "inline") {
      const x = el("button", { class: "x", type: "button", "aria-label": "Close chat" }, "×");
      x.addEventListener("click", () => this.#toggle(false));
      head.appendChild(x);
    }

    this.#log = el("div", {
      class: "log", role: "log", "aria-live": "polite", "aria-atomic": "false",
    });

    const form = el("form");
    this.#input = el("input", {
      type: "text", autocomplete: "off", maxlength: "500",
      placeholder: c.placeholder, "aria-label": "Your message",
    }) as HTMLInputElement;
    const send = el("button", { class: "send", type: "submit", "aria-label": "Send message" }, "↑");
    form.append(this.#input, send);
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

    if (c.greeting) this.#add(c.greeting, "assistant");
    if (c.layout === "inline") this.#open = true;

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.#open && c.layout !== "inline") this.#toggle(false);
    });
  }

  #toggle(open: boolean) {
    this.#open = open;
    this.#panel.hidden = !open;
    this.#launcher?.setAttribute("aria-expanded", String(open));
    if (open) this.#input.focus();
    else this.#launcher?.focus();   // focus must come back to the trigger
  }

  #add(text: string, role: Msg["role"]) {
    const m = el("div", { class: `m ${role === "user" ? "me" : "bot"}` }, text);
    this.#log.appendChild(m);
    this.#log.scrollTop = this.#log.scrollHeight;
    return m;
  }

  #typing() {
    const t = el("div", { class: "typ", "aria-label": "Assistant is typing" });
    t.append(el("i"), el("i"), el("i"));
    this.#log.appendChild(t);
    this.#log.scrollTop = this.#log.scrollHeight;
    return t;
  }

  async #send(raw: string) {
    const text = raw.trim();
    if (!text || this.#busy) return;
    this.#busy = true;
    this.#input.value = "";
    this.#add(text, "user");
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

      // Newline-delimited JSON, so the answer appears as it is written
      // rather than after a silent three-second pause. No parser needed —
      // split on newlines and keep the trailing partial for the next read.
      const reader = res.body?.getReader();
      if (!reader) throw new Error("no body");
      const dec = new TextDecoder();
      let buf = "";
      let bubble: HTMLElement | null = null;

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
          let ev: { type: string; text?: string; conversationId?: string };
          try { ev = JSON.parse(l); } catch { continue; }
          if (ev.conversationId) this.#conversationId = ev.conversationId;
          if (ev.type === "delta" && ev.text) {
            if (!bubble) { typing.remove(); bubble = this.#add("", "assistant"); }
            bubble.textContent = (bubble.textContent || "") + ev.text;
            this.#log.scrollTop = this.#log.scrollHeight;
          } else if (ev.type === "done") {
            typing.remove();
            if (bubble) bubble.textContent = ev.text || bubble.textContent;
            else this.#add(ev.text || "Sorry — something went wrong.", "assistant");
            bubble = bubble || null;
          }
        }
      }
      typing.remove();
    } catch {
      typing.remove();
      this.#add("Sorry — I couldn't reach the server. Please try again.", "assistant");
    } finally {
      this.#busy = false;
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
