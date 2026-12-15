"use client";

import { useEffect, useRef, useState } from "react";

// Only opaque entry fingerprints. No message, name, account or link is kept here.
const key = "ahc-read-v1";
function history() {
  const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
}

/** Today only previews. In the feed, observe the post header or the expanded reply itself. */
export function Unread({ ids, mark = false }: { ids: string[]; mark?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fresh, setFresh] = useState(false);
  const fingerprint = ids.join(",");
  useEffect(() => {
    if (!fingerprint || !ref.current) return;
    const entries = fingerprint.split(",");
    try {
      const read = history();
      setFresh(entries.some(id => !read.includes(id)));
      if (!mark || !("IntersectionObserver" in window)) return;
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        try {
          const saved = history().filter(id => !entries.includes(id));
          localStorage.setItem(key, JSON.stringify([...saved, ...entries].slice(-500)));
        } catch { /* Storage can be disabled. */ }
        observer.disconnect();
      }, { rootMargin: "-64px 0px -70px" });
      observer.observe(ref.current);
      return () => observer.disconnect();
    } catch { /* A storage preference must never block reading. */ }
  }, [fingerprint, mark]);
  return <span ref={ref} className="inline-block min-h-px">{fresh && fingerprint && <span className="mr-2 rounded-full bg-ok-bg px-2 py-1 text-badge font-bold text-ok-ink">New</span>}</span>;
}
