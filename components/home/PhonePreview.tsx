"use client";

import { CalendarDays, Check, Hand, Heart, ListChecks, MessageCircle, RotateCcw, Users } from "lucide-react";
import { useState } from "react";
import { SAMPLE_CIRCLE, SAMPLE_PEOPLE } from "@/lib/sample-circle";
import { Avatar } from "@/components/ui/Avatar";

const sections = ["Today", "Feed", "People"] as const;
const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-700 px-4 text-note font-bold text-white hover:bg-primary-900";

/** All choices are fictional and live in this component until reset or reload. */
export function PhonePreview() {
  const [section, setSection] = useState<(typeof sections)[number]>("Today");
  const [going, setGoing] = useState(false);
  const [done, setDone] = useState(false);
  const [replied, setReplied] = useState(false);

  return (
    <section id="sample-circle" aria-labelledby="sample-heading" tabIndex={-1}
      className="@container mx-auto w-full max-w-[28rem] scroll-mt-18 rounded-[1.75rem] bg-[#f8f6f0] p-4 text-ink-900 shadow-[0_24px_65px_-20px_#05152f88] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-hint font-semibold text-attn-ink"><Heart fill="currentColor" size={16} /> Sample circle</p>
        <button className="inline-flex min-h-11 items-center gap-1.5 px-2 text-hint font-semibold text-primary-700" onClick={() => {
          setGoing(false); setDone(false); setReplied(false); setSection("Today");
        }}><RotateCcw size={15} /> Reset</button>
      </div>
      <h2 id="sample-heading" className="font-display text-[1.8rem] leading-tight text-primary-900">{SAMPLE_CIRCLE.person_name}</h2>
      <div role="group" aria-label="Explore the sample circle" className="my-3 flex flex-col rounded-xl @min-[13rem]:flex-row bg-[#e9e5dc] p-1">
        {sections.map(label => (
          <button key={label} onClick={() => setSection(label)} aria-pressed={section === label}
            className="min-h-11 flex-1 rounded-lg text-note font-semibold text-primary-900 aria-pressed:bg-white aria-pressed:shadow-sm">{label}</button>
        ))}
      </div>
      <div className="space-y-3 sm:min-h-[17rem]" aria-live="polite">
        {section === "Today" && <>
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="flex items-center gap-2 text-hint font-semibold text-primary-700"><CalendarDays size={18} /> Today at 2 PM</p>
            <h3 className="mt-2 text-name font-semibold">Ride to the clinic</h3>
            <p className="mb-3 text-note text-ink-500">{going ? "You’re going. The circle can see you’ve got it." : "Margaret needs someone to go with her."}</p>
            <button className={action} onClick={() => setGoing(!going)}>{going ? <><Check size={17} /> Undo</> : <><Hand size={17} /> I’ll go</>}</button>
          </div>
          <button aria-pressed={done} onClick={() => setDone(!done)} className="flex min-h-16 w-full flex-wrap items-center gap-2 rounded-2xl bg-white p-4 text-left font-semibold shadow-sm">
            <ListChecks className="shrink-0 text-primary-700" /><span className={done ? "line-through" : ""}>Bring lunch</span>
            <span className="ml-auto text-hint text-primary-700">{done ? "Undo" : "Mark done"}</span>
          </button>
        </>}
        {section === "Feed" && <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <p className="flex items-center gap-2 font-semibold"><Avatar name="Lisa Lee" /> Lisa Lee</p>
          <p>Mom loved our walk after lunch. Can someone bring her blue sweater tonight?</p>
          {replied && <p className="rounded-xl bg-sky-100 p-3"><strong>You</strong> · I’ll bring it!</p>}
          <button className={action} onClick={() => setReplied(!replied)}><MessageCircle size={17} />{replied ? "Undo reply" : "Reply “I’ll bring it!”"}</button>
          {going && <p className="text-note text-ok-ink">You’re taking Margaret to the clinic.</p>}
        </div>}
        {section === "People" && <div className="rounded-2xl bg-white p-4 shadow-sm">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-primary-900"><Users size={17} /> Margaret’s care team</h3>
          {SAMPLE_PEOPLE.map(person => <p key={person.id} className="flex flex-wrap items-center gap-2 py-2 text-note"><Avatar name={person.name} />
            <span className="font-semibold">{person.name}</span><span className="ml-auto text-right text-hint text-ink-500">{person.roleLabel}</span></p>)}
        </div>}
      </div>
      <p className="mt-3 text-center text-hint text-ink-500">Try it freely. Nobody is contacted or notified.</p>
    </section>
  );
}
