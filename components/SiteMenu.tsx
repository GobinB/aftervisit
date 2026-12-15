"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";

const MENU_LINKS = [
  { href: "/#sample-circle", label: "Try a sample circle" },
  { href: "/#how", label: "How it works" },
  { href: "/about", label: "About" },
  { href: "/care-teams", label: "For care teams" },
  { href: "/privacy", label: "Privacy" },
  { href: "/contact", label: "Contact and feedback" },
];

/** Links that do not fit in the phone header. Desktop shows them inline. */
export function SiteMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    }
    function onPointer(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  return (
    <div ref={root} className="lg:hidden">
      <button
        ref={button}
        type="button"
        className="inline-flex min-h-11 items-center rounded-full px-[12px] font-semibold text-ink-900 ring-1 ring-ink-900/20 hover:ring-ink-900/40"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <Menu className="@min-[19rem]:hidden" size={22} aria-hidden="true" />
        <span className="@max-[19rem]:sr-only">Menu</span>
      </button>
      {open ? (
        <div id={menuId} role="group" aria-label="Site" className="absolute top-full right-0 z-40 mt-2 max-h-[75dvh] w-64 max-w-[calc(100vw-40px)] overflow-y-auto shadow-lg rounded-xl border border-border-200 bg-white p-2">
          {MENU_LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-12 items-center rounded-lg px-3 font-medium text-ink-900 hover:bg-surface-50"
              onClick={() => setOpen(false)}
            >
              {label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
