import type { Metadata } from "next";

// Each clinic's booking page is shared by the clinic itself (link / QR), not listed in search.
export const metadata: Metadata = { title: "Book an appointment", robots: { index: false, follow: false } };

export default function BookLayout({ children }: { children: React.ReactNode }) {
    return children;
}
