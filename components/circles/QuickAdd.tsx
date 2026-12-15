"use client";

import { CalendarPlus, Camera, ChevronRight, ListPlus, MessageCirclePlus, Pill, Plus, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

const icons = { feed: MessageCirclePlus, event: CalendarPlus, reminder: ListPlus, medicine: Pill, visit: Camera, person: UserPlus };
export type AddChoice = { icon: keyof typeof icons; label: string; href: string };

// Only intercept navigation after the target form is ready. Before then the link still works.
export function useQuickAdd(action: AddChoice["icon"], fieldId: string, expand: (open: boolean) => void) {
  useEffect(() => {
    const name = `circle:add:${action}`;
    function open(event: Event) {
      event.preventDefault();
      expand(true);
      requestAnimationFrame(() => document.getElementById(fieldId)?.focus());
    }
    window.addEventListener(name, open);
    return () => window.removeEventListener(name, open);
  }, [action, fieldId, expand]);
}

export function QuickAdd({ choices, person }: { choices: AddChoice[]; person: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  if (!choices.length) return null;
  return (
    <>
      <button
        type="button"
        aria-label="Add to circle"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
        className="inline-flex min-h-11 items-center gap-1 rounded-full bg-primary-700 px-4 text-label font-semibold text-white shadow-sm hover:bg-primary-900"
      >
        <Plus size={19} aria-hidden="true" /> Add
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="quick-add-title"
        onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}
        className="fixed inset-0 m-auto w-[min(26rem,94vw)] rounded-3xl bg-white text-ink-900 shadow-xl backdrop:bg-primary-900/45"
      >
        <div className="p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-display text-section break-words text-primary-900" id="quick-add-title">Add for {person}</h2>
            <button className="grid size-11 shrink-0 place-items-center rounded-full bg-paper-100" onClick={() => dialog.current?.close()} aria-label="Close"><X size={20} /></button>
          </div>
          {choices.map(({ icon, label, href }) => {
            const Icon = icons[icon];
            return (
              <Link
                key={icon}
                href={href}
                onClick={() => dialog.current?.close()}
                onNavigate={(event) => {
                  // Reopen the form in place so a second Add never discards a draft.
                  if (new URL(href, location.href).pathname !== location.pathname) return;
                  const request = new Event(`circle:add:${icon}`, { cancelable: true });
                  if (!window.dispatchEvent(request)) event.preventDefault();
                }}
                className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 text-label font-semibold text-primary-900 hover:bg-sky-100"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-100 text-primary-700"><Icon size={21} /></span>
                {label}<ChevronRight className="ml-auto" size={17} />
              </Link>
            );
          })}
        </div>
      </dialog>
    </>
  );
}
