import Link from "next/link";
import { SiteNav } from "@/components/chrome/site-nav";
import { SiteFooter } from "@/components/chrome/site-footer";

/**
 * Same markup and classes as the static template's auth pages — these
 * replace public/site/{login,signup}.html rather than redesigning them,
 * so nothing about the look changes when the forms start working.
 */
export function AuthShell({
  eyebrow, title, lead, children, footer, aside = true,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  aside?: boolean;
}) {
  return (
    <>
      <SiteNav />
      <main id="main">
        <section className="section auth">
          <div className="wrap auth__wrap">
            <div className="auth__form rv">
              <p className="eyebrow">{eyebrow}</p>
              <h1 className="h2 display">{title}</h1>
              <p className="small muted auth__lead">{lead}</p>
              {children}
              {footer}
            </div>
            {aside && (
              <aside className="auth__aside rv" aria-hidden="true">
                <div className="browser">
                  <div className="browser__bar">
                    <span className="browser__dots"><i /><i /><i /></span>
                    <span className="browser__url mono">northwind.example</span>
                  </div>
                  <div className="auth__demo">
                    <div className="auth__msg auth__msg--u">Do you ship to Germany?</div>
                    <div className="auth__msg auth__msg--b">Yes — standard delivery is 3–5 working days, and free over €60.</div>
                    <div className="auth__msg auth__msg--u">What about returns?</div>
                    <div className="auth__msg auth__msg--b">Thirty days from delivery, unworn with tags attached.</div>
                  </div>
                </div>
                <p className="small muted auth__cap">
                  Answering from a 7-source knowledge base · 1.2s average
                </p>
              </aside>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

export function AuthAlt({ children }: { children: React.ReactNode }) {
  return <p className="small auth__alt">{children}</p>;
}

export { Link };
