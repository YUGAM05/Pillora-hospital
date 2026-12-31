import type { Metadata } from "next";

export const metadata: Metadata = { title: "Check a prescription", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
    return children;
}
