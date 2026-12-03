import type { Metadata } from "next";

// The tab says the step, like the page heading does.
export const metadata: Metadata = { title: { absolute: "Who should see this? · All Hands Care" } };

export default function ShareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
