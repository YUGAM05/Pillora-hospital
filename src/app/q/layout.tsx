import type { Metadata } from "next";

export const metadata: Metadata = { title: "Queue", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function QueueScreenLayout({ children }: { children: React.ReactNode }) {
    return children;
}
