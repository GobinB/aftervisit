import type { Metadata } from "next";

// The tab says the step, like the page heading does.
export const metadata: Metadata = { title: { absolute: "Review the draft · All Hands Care" } };

export default function ReviewLayout({ children }: { children: React.ReactNode }) {
  return children;
}
