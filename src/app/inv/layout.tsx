import type { Metadata } from "next";

export const metadata: Metadata = { title: "Your bill", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function PatientBillLayout({ children }: { children: React.ReactNode }) {
    return children;
}
