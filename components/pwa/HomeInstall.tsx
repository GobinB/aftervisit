"use client";

import { ChevronDown, Smartphone, EllipsisVertical, Share, SquarePlus } from "lucide-react";
import { useInstallState } from "@/components/pwa/install-state";
import { installCardShows, InstallApp, useInstallPlatform } from "@/components/pwa/InstallApp";
import { isIosPlatform, type InstallPlatform } from "@/lib/install-platform";

const INSTALL = [
  {
    key: "ios",
    phone: "iPhone and iPad",
    steps: [
      { icon: Share, text: "Tap Share: at the bottom on iPhone (tap ••• first if you don't see it), at the top on iPad." },
      { icon: SquarePlus, text: "Tap Add to Home Screen, then Add." },
    ],
  },
  {
    key: "android",
    phone: "Android",
    steps: [
      { icon: EllipsisVertical, text: "Open this site in Chrome and tap the menu." },
      { icon: SquarePlus, text: "Tap Install app or Add to Home screen." },
    ],
  },
] as const;

/**
 * Which of the general steps to show under the install card. A phone whose card already shows its own
 * steps (iPhone and iPad) or a real Install button (Android) gets nothing more, so the steps are never
 * shown twice. A computer, or a phone not yet known, gets both phones' steps.
 */
export function generalStepsFor(platform: InstallPlatform | null, cardShows: boolean): ("ios" | "android")[] {
  if (!platform || platform === "other") return ["ios", "android"];
  if (isIosPlatform(platform)) return cardShows ? [] : ["ios"];
  return cardShows ? [] : ["android"];
}

/** "Put it on your phone like an app" on the home page: the install card, then the steps it does not cover. */
export function HomeInstall() {
  const { prompt, installed } = useInstallState();
  const platform = useInstallPlatform();
  if (installed) return null;
  const show = generalStepsFor(platform, installCardShows(platform, prompt, installed));
  const cards = INSTALL.filter(({ key }) => show.includes(key));
  return (
    <section className="bg-[#FCEDEA] px-4 py-3 sm:px-6" aria-label="Install All Hands Care">
      <details className="group mx-auto max-w-[1072px]">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 font-semibold text-primary-900 [&::-webkit-details-marker]:hidden">
          <Smartphone className="shrink-0" size={22} />
          Add to your Home Screen
          <ChevronDown className="ml-auto shrink-0 group-open:rotate-180" size={20} />
        </summary>
        <p className="pb-3 text-ink-500">Open All Hands Care with one tap. You can also keep using it in your browser.</p>
        <div className="max-w-xl">
          <InstallApp />
        </div>
        {cards.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {cards.map(({ phone, steps }) => (
              <div key={phone} className="rounded-xl bg-white p-5">
                <p className="text-[12px] font-semibold tracking-[0.12em] text-ink-500 uppercase">{phone}</p>
                <ol className="mt-3 space-y-3">
                  {steps.map(({ icon: Icon, text }, index) => (
                    <li key={text} className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#FCEDEA] font-semibold text-attn-ink">{index + 1}</span>
                      <Icon className="size-5 shrink-0 text-primary-700" aria-hidden="true" />
                      <span className="text-ink-900">{text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        ) : null}
      </details>
    </section>
  );
}
