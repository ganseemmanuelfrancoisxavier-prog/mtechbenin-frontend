"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

export default function RoutePrefetcher() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const queued = new Set();
    let idleId = null;
    let timerId = null;

    const scanLinks = () => {
      idleId = null;
      timerId = null;
      document.querySelectorAll("a[href]").forEach((anchor) => {
        if (anchor.target || anchor.hasAttribute("download")) return;
        try {
          const url = new URL(anchor.href, window.location.href);
          if (url.origin !== window.location.origin || url.hash) return;
          const href = `${url.pathname}${url.search}`;
          if (url.pathname === pathname || queued.has(href)) return;
          queued.add(href);
          router.prefetch(href);
        } catch {
          // Ignore malformed links while keeping navigation unaffected.
        }
      });
    };

    const schedule = () => {
      if (idleId !== null || timerId !== null) return;
      if ("requestIdleCallback" in window) {
        idleId = window.requestIdleCallback(scanLinks, { timeout: 4000 });
      } else {
        timerId = window.setTimeout(scanLinks, 800);
      }
    };

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();

    return () => {
      observer.disconnect();
      if (idleId !== null && "cancelIdleCallback" in window) window.cancelIdleCallback(idleId);
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [pathname, router]);

  return null;
}
