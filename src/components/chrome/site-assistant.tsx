"use client";

import { useEffect } from "react";
import { SITE_ASSISTANT_KEY } from "@/lib/site";

/**
 * Our own widget on our own marketing pages — loaded exactly the way a
 * customer loads it, one script tag with a key, so we live with what we ship.
 *
 * Rendered by the site footer, which the marketing and sign-in pages have
 * and the dashboard does not: someone stuck at sign-up can ask, and the
 * assistant never floats over a customer's own playground.
 *
 * Removal is deferred a tick and cancelled by the next mount. Moving between
 * two marketing pages unmounts one footer and mounts another in the same
 * commit; without the deferral the chat would close and reboot on every
 * click. (React's development double-mount is the same shape.)
 */
let pendingRemoval: number | undefined;

export function SiteAssistant() {
  useEffect(() => {
    window.clearTimeout(pendingRemoval);
    if (!document.querySelector(`script[data-key="${SITE_ASSISTANT_KEY}"]`)) {
      const s = document.createElement("script");
      s.src = "/widget.js";
      s.dataset.key = SITE_ASSISTANT_KEY;
      s.async = true;
      document.body.appendChild(s);
    }
    return () => {
      pendingRemoval = window.setTimeout(() => {
        document.querySelectorAll(`script[data-key="${SITE_ASSISTANT_KEY}"], [data-chatbrace]`)
          .forEach((n) => n.remove());
      }, 0);
    };
  }, []);

  return null;
}
