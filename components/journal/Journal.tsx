"use client";

import { ChevronDown, RefreshCw, Camera, Check, Frown, HeartPulse, ImageIcon, LockKeyhole, Meh, MessageCircle, Send, Smile, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useQuickAdd } from "@/components/circles/QuickAdd";
import { Unread } from "./Unread";
import { useEffect, useRef, useState, useTransition } from "react";
import { journalAction, journalPhotoAction } from "@/app/actions/journal";
import { Avatar } from "@/components/ui/Avatar";
import { LocalTime } from "@/components/ui/LocalTime";
import { AUDIENCES, MOODS, type Change, type Post } from "@/lib/schema/journal";
import { openPhoto, preparePhoto } from "./photo";

const card = "rounded-2xl border border-border-200 bg-white shadow-sm";
const control =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-note font-semibold text-primary-700 hover:bg-sky-100 disabled:opacity-50";
const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-700 px-5 font-semibold text-white hover:bg-primary-900 disabled:bg-paper-100 disabled:text-ink-500";
const field =
  "w-full rounded-xl border border-border-200 bg-surface-50 px-3 py-2.5 text-label text-ink-900 placeholder:text-ink-500 focus:border-primary-700 focus:bg-white";
const faces = { Good: Smile, Mixed: Meh, Low: Frown };
const common = ["Pain", "Fatigue", "Headache", "Nausea", "Cough", "Poor sleep"];

function useChange() {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  function submit(input: Change, done: () => void) {
    setError("");
    start(async () => {
      try {
        const result = await journalAction(input);
        if (!result.ok) setError(result.error);
        else done();
      } catch {
        setError("Check your connection and try again.");
      }
    });
  }
  return {
    busy,
    submit,
    error: error && (
      <p role="alert" className="my-2 text-note text-attn-ink">
        {error}
      </p>
    ),
  };
}

function Photo({ src, alt }: { src: string; alt: string }) {
  return <Image unoptimized width={1024} height={768} src={src} alt={alt} className="mt-3 max-h-96 w-full rounded-xl bg-surface-50 object-contain" />;
}

export function RefreshFeed() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className={control} disabled={pending} onClick={() => start(() => router.refresh())}>
      <RefreshCw size={16} className={pending ? "animate-spin" : ""} />
      {pending ? "Refreshing…" : "Refresh"}
    </button>
  );
}

export function Composer({ circleId, startOpen, compose }: { circleId: string; startOpen: boolean; compose: boolean }) {
  const [expanded, setExpanded] = useState(startOpen || compose);
  useQuickAdd("feed", "journal-body", setExpanded);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (compose) {
      setExpanded(true);
      requestAnimationFrame(() => input.current?.focus());
    }
  }, [compose]);
  const [body, setBody] = useState("");
  const [mood, setMood] = useState<Post["mood"]>(null);
  const [audience, setAudience] = useState<Post["audience"]>("family");
  const [panel, setPanel] = useState<"Mood" | "Symptoms" | null>(null);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [photo, setPhoto] = useState<Awaited<ReturnType<typeof preparePhoto>>>();
  const [processing, setProcessing] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const [posted, setPosted] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const { submit, busy, error } = useChange();
  const tags = Array.from(new Set([...symptoms, custom.trim()].filter(Boolean)));
  const ready = !!(body.trim() || mood || tags.length || photo) && tags.length <= 8;
  async function attach(image: File) {
    setProcessing(true);
    setPhotoError(false);
    try {
      setPhoto(await preparePhoto(image));
    } catch {
      setPhotoError(true);
    } finally {
      setProcessing(false);
    }
  }
  return (
    <div className={card}>
      <button type="button" aria-expanded={expanded} aria-controls="share-update" onClick={() => setExpanded(!expanded)}
        className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left font-semibold text-primary-700 hover:bg-sky-100">
        <MessageCircle size={20} /> {expanded ? "Write an update" : "Share an update"}
        <span className="ml-auto text-hint">{expanded ? "Collapse" : "＋"}</span>
      </button>
    <form
      id="share-update"
      hidden={!expanded}
      onChange={() => setPosted(false)}
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || busy || processing) return;
        submit({ circleId, audience, body, mood, symptoms: tags, photo: photo?.photo }, () => {
          setBody("");
          setMood(null);
          setSymptoms([]);
          setCustom("");
          setPanel(null);
          setPhoto(undefined);
          setPhotoError(false);
          setAudience("family");
          setPosted(true);
        });
      }}
    >
      <fieldset disabled={busy} className="@container min-w-0 px-4 pb-4">
        <legend className="sr-only">Share an update</legend>
        <label htmlFor="journal-body" className="font-display text-name text-primary-900">
          How did today go?
        </label>
        <textarea
          ref={input}
          id="journal-body"
          rows={2}
          maxLength={2000}
          className={`${field} mt-3 block resize-y`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Share a small win, a change, or something the next person should know…"
        />
        <div className="mt-2 flex flex-wrap gap-1 @max-[21rem]:[&>button]:gap-1 @max-[21rem]:[&>button]:px-1.5">
          {(["Mood", "Symptoms"] as const).map((label) => (
            <button
              type="button"
              key={label}
              aria-expanded={panel === label}
              className={`${control} aria-expanded:bg-sky-100`}
              onClick={() => {
                setPanel(panel === label ? null : label);
                setPosted(false);
              }}
            >
              {label === "Mood" ? <Smile size={19} /> : <HeartPulse size={19} />}
              {label}
            </button>
          ))}
          <input
            ref={file}
            type="file"
            hidden
            aria-label="Choose photo"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const image = e.target.files?.[0];
              e.target.value = "";
              if (image) void attach(image);
            }}
          />
          <button type="button" disabled={processing} className={control} onClick={() => file.current?.click()}>
            <Camera size={19} />
            {processing ? "Preparing…" : photo ? "Replace photo" : "Photo"}
          </button>
        </div>
        {panel === "Mood" && (
          <div className="mt-2 flex flex-wrap gap-2">
            {MOODS.map((value) => {
              const Face = faces[value];
              return (
                <button
                  type="button"
                  key={value}
                  aria-pressed={mood === value}
                  className={`${control} border border-border-200 aria-pressed:bg-sky-100`}
                  onClick={() => {
                    setMood(mood === value ? null : value);
                    setPanel(null);
                  }}
                >
                  <Face size={20} />
                  {value}
                </button>
              );
            })}
          </div>
        )}
        {panel === "Symptoms" && (
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap gap-2">
              {common.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={symptoms.includes(tag)}
                  className={`${control} border border-border-200 aria-pressed:bg-sky-100`}
                  onClick={() => setSymptoms(symptoms.includes(tag) ? symptoms.filter((s) => s !== tag) : [...symptoms, tag])}
                >
                  {symptoms.includes(tag) && <Check size={16} />}
                  {tag}
                </button>
              ))}
            </div>
            <input
              className={field}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  setPanel(null);
                }
              }}
              aria-label="Other symptom"
              placeholder="Other symptom"
              maxLength={60}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
          </div>
        )}
        {(mood || tags.length > 0) && (
          <div className="mt-3" aria-live="polite">
            <Tags mood={mood} symptoms={tags} />
          </div>
        )}
        {photoError && (
          <p role="alert" className="text-attn-ink">
            Couldn’t attach this photo. Try a smaller JPEG, PNG or WebP under 10 MB.
          </p>
        )}
        {photo && (
          <>
            <Photo src={photo.preview} alt="Photo to share" />
            <button type="button" className={control} onClick={() => setPhoto(undefined)}>
              <X size={16} />
              Remove photo
            </button>
          </>
        )}
        <div className="mt-2 flex flex-col gap-2 border-t border-border-200 bg-white py-2 @min-[17rem]:flex-row @min-[17rem]:items-end">
          <label className="min-w-0 flex-1 text-hint font-semibold text-ink-500">
            <span className="flex items-center gap-1.5">
              <LockKeyhole size={14} />
              Share with
            </span>
            {/* The system picker handles input. A wrapping label keeps the entire selection visible. */}
            <span className="relative mt-1 flex min-h-12 scroll-my-[calc(6rem+env(safe-area-inset-bottom))] items-center gap-2 rounded-xl border border-border-200 px-3 py-2 text-label text-primary-900 focus-within:ring-2 focus-within:ring-primary-700">
              <span aria-hidden="true">{AUDIENCES[audience]}</span>
              <ChevronDown size={18} className="ml-auto shrink-0" aria-hidden="true" />
              <select
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={audience}
                onChange={(e) => setAudience(e.target.value as Post["audience"])}
              >
                <option value="family">{AUDIENCES.family}</option>
                <option value="team">{AUDIENCES.team}</option>
              </select>
            </span>
          </label>
          <button type="submit" disabled={!ready || busy || processing} className={`${primary} min-h-12 scroll-mb-[calc(5rem+env(safe-area-inset-bottom))]`}>
            <Send size={17} />
            {busy ? "Posting…" : "Post"}
          </button>
        </div>
        <p className="mt-2 text-hint text-ink-500">
          {audience === "team" ? "The caregiver, family and case managers" : "The caregiver and family"} with feed access can see this, including
          people added later.
        </p>
        {error}
        {posted && (
          <p role="status" className="mt-2 font-semibold text-ok-ink">
            Update shared.
          </p>
        )}
      </fieldset>
    </form>
    </div>
  );
}

export function Tags({ mood, symptoms }: Pick<Post, "mood" | "symptoms">) {
  const Face = mood && faces[mood];
  return (
    <div className="flex flex-wrap gap-2 text-hint font-semibold">
      {Face && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-primary-900">
          <span className="sr-only">Mood </span>
          <Face size={17} />
          {mood}
        </span>
      )}
      {symptoms.map((tag) => (
        <span key={tag} className="rounded-full bg-know-bg px-3 py-1 break-all text-know-ink">
          <span className="sr-only">Symptom </span>
          {tag}
        </span>
      ))}
    </div>
  );
}

function ViewPhoto({ circleId, id }: { circleId: string; id: string }) {
  const [src, setSrc] = useState("");
  const [busy, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return src ? (
    <Photo src={src} alt="Shared with this update" />
  ) : (
    <button
      type="button"
      disabled={busy}
      className={`${control} bg-surface-50`}
      onClick={() =>
        start(async () => {
          try {
            const photo = await journalPhotoAction({ circleId, id });
            if (photo) {
              setSrc(await openPhoto(photo));
              return;
            }
          } catch {
            /* Keep the post usable if the photo cannot be opened. */
          }
          setFailed(true);
        })
      }
    >
      <ImageIcon size={18} />
      {busy ? "Opening…" : failed ? "Photo unavailable. Try again" : "View photo"}
    </button>
  );
}

function Remove({ circleId, id, kind }: { circleId: string; id: string; kind: "post" | "reply" }) {
  const { submit, busy, error } = useChange();
  return (
    <div className="ml-auto">
      <button
        type="button"
        className={`${control} hover:text-attn-ink`}
        aria-label={`Delete ${kind}`}
        disabled={busy}
        onClick={() => {
          if (window.confirm(kind === "post" ? "Delete this update and all its replies?" : "Delete this reply?"))
            submit({ circleId, id, kind }, () => {});
        }}
      >
        <Trash2 size={17} />
      </button>
      {error}
    </div>
  );
}

export function Thread({ circleId, post, canPost }: { circleId: string; post: Post; canPost: boolean }) {
  const { submit, busy, error } = useChange();
  const [reply, setReply] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <article className={`${card} space-y-3 p-4 [overflow-wrap:anywhere] sm:p-5`}>
      <header className="flex items-center gap-3">
        <Avatar name={post.name.replace(/ \(you\)$/, "")} />
        <div>
          <h3 className="font-semibold"><Unread ids={post.readKey ? [post.readKey] : []} mark />{post.name}</h3>
          <p className="text-hint text-ink-500">
            <LocalTime iso={post.createdAt} /> · {AUDIENCES[post.audience]}
          </p>
        </div>
        {post.removable && <Remove circleId={circleId} id={post.id} kind="post" />}
      </header>
      {post.body && <p className="whitespace-pre-wrap">{post.body}</p>}
      {(post.mood || post.symptoms.length > 0) && <Tags {...post} />}
      {post.hasPhoto && <ViewPhoto circleId={circleId} id={post.id} />}
      {(canPost || post.replies.length > 0) && (
        <div className="border-t border-border-200 pt-2">
          <button type="button" className={control} aria-expanded={open} onClick={() => setOpen(!open)}>
            <MessageCircle size={18} />
            {!open && <Unread ids={post.replies.flatMap(reply => reply.readKey ? [reply.readKey] : [])} />}
            {post.replies.length ? `${post.replies.length} ${post.replies.length === 1 ? "reply" : "replies"}` : "Reply"}
          </button>
          {open && (
            <div className="space-y-3">
              {post.replies.map((item) => (
                <div key={item.id} className="rounded-xl bg-surface-50 px-3 pb-3">
                  <div className="flex min-h-11 items-center gap-2 text-hint">
                    <Unread ids={item.readKey ? [item.readKey] : []} mark /><strong>{item.name}</strong>
                    <LocalTime iso={item.createdAt} />
                    {item.removable && <Remove circleId={circleId} id={item.id} kind="reply" />}
                  </div>
                  <p className="whitespace-pre-wrap">{item.body}</p>
                </div>
              ))}
              {canPost && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit({ circleId, id: post.id, body: reply }, () => setReply(""));
                  }}
                >
                  <textarea
                    rows={2}
                    className={field}
                    aria-label="Your reply"
                    placeholder="Write a reply…"
                    maxLength={1000}
                    required
                    value={reply}
                    disabled={busy}
                    onChange={(e) => setReply(e.target.value)}
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-hint text-ink-500">Visible to the same people as this post.</p>
                    <button className={primary} disabled={!reply.trim() || busy}>
                      Send reply
                    </button>
                  </div>
                  {error}
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
