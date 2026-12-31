import type { Metadata } from "next";

export const metadata: Metadata = { title: "Your prescription", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function PatientRxLayout({ children }: { children: React.ReactNode }) {
    return children;
}
