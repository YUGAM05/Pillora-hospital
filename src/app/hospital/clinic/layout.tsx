"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarClock, CalendarRange, Users, Receipt, BarChart3, Settings2, ScrollText, NotebookPen, ShieldCheck, BellRing, ArrowLeft, Loader2, Search } from "lucide-react";
import api from "@/lib/api";
import { getToken, getUser } from "@/lib/tokenStorage";
import { t } from "@/i18n";
import { ClinicCtx, ClinicMe, ClinicPermission } from "./ClinicContext";

interface NavItem { href: string; label: string; icon: any; perms: ClinicPermission[] }

// Each item shows only for roles that can use it (the server checks again).
const NAV: NavItem[] = [
    { href: "/hospital/clinic", label: "nav.today", icon: CalendarClock, perms: ["queue"] },
    { href: "/hospital/clinic/patients", label: "nav.patients", icon: Users, perms: ["patientDemographics"] },
    { href: "/hospital/clinic/schedules", label: "nav.schedules", icon: CalendarRange, perms: ["schedules"] },
    { href: "/hospital/clinic/billing", label: "nav.billing", icon: Receipt, perms: ["billing"] },
    { href: "/hospital/clinic/reminders", label: "nav.reminders", icon: BellRing, perms: ["queue", "clinicSettings"] },
    { href: "/hospital/clinic/reports", label: "nav.reports", icon: BarChart3, perms: ["reports"] },
    { href: "/hospital/clinic/templates", label: "nav.templates", icon: NotebookPen, perms: ["templates"] },
    { href: "/hospital/clinic/setup", label: "nav.setup", icon: Settings2, perms: ["clinicSettings", "billing"] },
    { href: "/hospital/clinic/access-log", label: "nav.accessLog", icon: ScrollText, perms: ["auditView"] },
    { href: "/hospital/clinic/requests", label: "nav.requests", icon: ShieldCheck, perms: ["dataRequests"] },
];

export default function ClinicLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [me, setMe] = useState<ClinicMe | null>(null);
    const [state, setState] = useState<"loading" | "ready" | "notConfigured" | "error">("loading");
    const searchRef = useRef<HTMLInputElement>(null);

    const load = useCallback(async () => {
        setState("loading");
        try {
            const res = await api.get("/clinic/me");
            setMe(res.data);
            setState("ready");
        } catch (err: any) {
            setState(err?.response?.data?.code === "CLINIC_NOT_CONFIGURED" ? "notConfigured" : "error");
        }
    }, []);

    useEffect(() => {
        const user = getUser();
        if (!getToken() || !user || user.role !== "hospital") {
            window.location.replace("/login");
            return;
        }
        load();
    }, [load]);

    // "/" jumps to the patient search from anywhere (front-desk speed).
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement;
            if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(el?.tagName) && !el?.isContentEditable) {
                e.preventDefault();
                searchRef.current?.focus();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    if (state !== "ready" || !me) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
                <div className="ui-card max-w-md p-6 text-center">
                    {state === "loading" ? (
                        <p className="flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> {t("clinic.loading")}</p>
                    ) : (
                        <>
                            <p className="text-sm text-slate-700">{t(state === "notConfigured" ? "clinic.notConfigured" : "clinic.loadFailed")}</p>
                            <div className="mt-4 flex justify-center gap-2">
                                {state === "error" && <button className="ui-btn-primary" onClick={load}>{t("clinic.retry")}</button>}
                                <Link href="/hospital/dashboard" className="ui-btn-secondary">{t("clinic.backToDashboard")}</Link>
                            </div>
                        </>
                    )}
                </div>
            </div>
        );
    }

    const items = NAV.filter((n) => n.perms.some((p) => me.permissions.includes(p)));
    const isActive = (href: string) => (href === "/hospital/clinic" ? pathname === href : pathname?.startsWith(href));

    const onSearch = (e: React.FormEvent) => {
        e.preventDefault();
        const q = searchRef.current?.value.trim();
        if (q) router.push(`/hospital/clinic/patients?q=${encodeURIComponent(q)}`);
    };

    return (
        <ClinicCtx.Provider value={me}>
            <div className="min-h-screen bg-slate-50">
                <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
                    <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-2 sm:px-4">
                        <Link href="/hospital/dashboard" className="ui-btn-soft ui-btn-sm" aria-label={t("clinic.backToDashboard")}>
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">{me.hospital.name}</p>
                            <p className="truncate text-xs text-slate-500">{me.user.name} · {t(`role.${me.role}`)}</p>
                        </div>
                        {me.permissions.includes("patientDemographics") && (
                            <form onSubmit={onSearch} className="relative ml-auto w-full max-w-md">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input ref={searchRef} className="ui-input pl-9" placeholder={t("clinic.searchPlaceholder")} aria-label={t("clinic.searchPlaceholder")} />
                            </form>
                        )}
                    </div>
                    {/* Phone / tablet: menu as a scrolling row */}
                    <nav className="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden">
                        {items.map((n) => (
                            <Link key={n.href} href={n.href}
                                className={`ui-btn-sm ui-btn ${isActive(n.href) ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700"}`}>
                                <n.icon className="h-4 w-4" /> {t(n.label)}
                            </Link>
                        ))}
                    </nav>
                </header>
                <div className="mx-auto flex max-w-7xl gap-4 px-3 py-4 sm:px-4">
                    <nav className="hidden w-52 shrink-0 lg:block">
                        <ul className="sticky top-20 space-y-1">
                            {items.map((n) => (
                                <li key={n.href}>
                                    <Link href={n.href}
                                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${isActive(n.href) ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-white hover:text-slate-900"}`}>
                                        <n.icon className="h-4 w-4" /> {t(n.label)}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                    <main className="min-w-0 flex-1">{children}</main>
                </div>
            </div>
        </ClinicCtx.Provider>
    );
}
