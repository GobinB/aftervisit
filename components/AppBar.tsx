import Link from "next/link";
import { Logo, LogoMark } from "./Logo";
import { InstallButton } from "./pwa/InstallButton";
import { SiteMenu } from "./SiteMenu";


export const SOURCE_URL = "https://github.com/GobinB/aftervisit";

/** `minimal` hides the marketing links inside the create flow. Sign in goes to /circles, which asks a signed-out visitor to sign in. */
export function AppBar({ minimal = false }: { minimal?: boolean }) {
  return (
    <header className="no-print sticky top-0 z-30 @container h-16 border-b border-border-200 bg-white sm:h-[72px]">
      <div className="mx-auto flex h-full max-w-[1120px] items-center justify-between gap-2 px-[16px] sm:px-6">
        <div className="@container min-w-[50px] flex-1">
          <Link href="/" className="-ml-1 inline-flex min-h-11 items-center rounded-lg p-1" aria-label="All Hands Care home">
            <LogoMark size={32} className="@min-[194px]:hidden" />
            <Logo size={36} className="@max-[194px]:hidden @min-[220px]:hidden" />
            <Logo size={40} className="@max-[220px]:hidden" />
          </Link>
        </div>
        {minimal ? <InstallButton /> : (
          <nav aria-label="Main" className="relative flex shrink-0 items-center gap-2">
            <Link href="/#how" className="hidden rounded-lg px-3 py-2 font-medium text-ink-900/80 hover:text-primary-900 lg:inline-block">
              How it works
            </Link>
            <Link href="/privacy" className="hidden rounded-lg px-3 py-2 font-medium text-ink-900/80 hover:text-primary-900 lg:inline-block">
              Privacy
            </Link>
            <Link href="/about" className="hidden rounded-lg px-3 py-2 font-medium text-ink-900/80 hover:text-primary-900 lg:inline-block">
              About
            </Link>
            <Link href="/#sample-circle" className="hidden min-h-11 items-center rounded-full border border-primary-700 px-4 font-semibold text-primary-700 hover:bg-sky-100 lg:inline-flex">
              Try a sample circle
            </Link>
            <SiteMenu />
            <Link
              href="/circles"
              className="inline-flex min-h-11 items-center rounded-full px-[12px] font-semibold whitespace-nowrap sm:px-4 text-ink-900 ring-1 ring-ink-900/20 hover:ring-ink-900/40"
            >
              Sign in
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
