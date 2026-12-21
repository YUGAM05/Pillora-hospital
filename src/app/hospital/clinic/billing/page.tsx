"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ListChecks, Loader2, Plus, Search } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan } from "../ClinicContext";
import { errMsg, isoDay, typingInField } from "../patients/shared";
import { addDays, fmtDayLabel, fmtTime } from "../queue/shared";
import { InvoiceSummary, STATUS_STYLE, rs } from "./shared";

type Filter = "" | "due" | "paid" | "cancelled";

/** Today's bills by default; search by bill number or patient ID across all days. */
export default function BillingPage() {
    const router = useRouter();
    const can = useCan();
    const today = isoDay();
    const [day, setDay] = useState(today);
    const [status, setStatus] = useState<Filter>("");
    const [q, setQ] = useState("");
    const [items, setItems] = useState<InvoiceSummary[] | null>(null);
    const [more, setMore] = useState(false);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setError("");
        const term = q.trim();
        try {
            const params: Record<string, string> = term ? { q: term } : { from: day, to: day };
            if (status) params.status = status;
            const r = await api.get("/clinic/invoices", { params });
            setItems(r.data.items || []); setMore(!!r.data.more);
        } catch (e) { setError(errMsg(e)); setItems([]); }
    }, [day, status, q]);

    useEffect(() => { const timer = setTimeout(load, q ? 250 : 0); return () => clearTimeout(timer); }, [load, q]);

    // N = new bill (when not typing).
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (typingInField(e) || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === "n" || e.key === "N") { e.preventDefault(); router.push("/hospital/clinic/billing/new"); }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [router]);

    const live = (items || []).filter((i) => i.status !== "cancelled");
    const sum = (k: keyof InvoiceSummary) => live.reduce((a, i) => a + (i[k] as number), 0);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
                <div className="mr-auto">
                    <h1 className="ui-title">{t("nav.billing")}</h1>
                    <p className="ui-subtitle">{t("bill.subtitle")}</p>
                </div>
                {can("clinicSettings") && <Link href="/hospital/clinic/billing/services" className="ui-btn-secondary"><ListChecks className="h-4 w-4" /> {t("bill.priceList")}</Link>}
                <Link href="/hospital/clinic/billing/new" className="ui-btn-primary"><Plus className="h-4 w-4" /> {t("bill.new")} <kbd className="ml-1 text-[10px] text-blue-200">N</kbd></Link>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-72">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input className="ui-input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("bill.search")} aria-label={t("bill.search")} />
                </div>
                {!q.trim() && (
                    <div className="flex items-center gap-1">
                        <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setDay(addDays(day, -1))} aria-label={t("queue.prevDay")}><ChevronLeft className="h-4 w-4" /></button>
                        <input type="date" className="ui-input w-40" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label={t("queue.date")} />
                        <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setDay(addDays(day, 1))} aria-label={t("queue.nextDay")}><ChevronRight className="h-4 w-4" /></button>
                        {day !== today && <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setDay(today)}>{t("nav.today")}</button>}
                    </div>
                )}
                <div className="ui-segmented">
                    {(["", "due", "paid", "cancelled"] as Filter[]).map((s) => (
                        <button key={s || "all"} type="button" className={`ui-segment ${status === s ? "ui-segment-active" : ""}`} onClick={() => setStatus(s)}>{t(`bill.filter.${s || "all"}`)}</button>
                    ))}
                </div>
            </div>

            {items && items.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-3">
                    <div className="ui-card p-4"><p className="ui-hint">{q.trim() ? t("bill.found") : day === today ? t("bill.billedToday") : t("bill.billedOn", { day: fmtDayLabel(day) })}</p><p className="text-xl font-semibold text-slate-900">{rs(sum("totalPaise"))}</p><p className="ui-hint">{t("bill.nBills", { n: live.length })}</p></div>
                    <div className="ui-card p-4"><p className="ui-hint">{t("bill.received")}</p><p className="text-xl font-semibold text-emerald-700">{rs(sum("paidPaise") - sum("refundedPaise"))}</p></div>
                    <div className="ui-card p-4"><p className="ui-hint">{t("bill.stillDue")}</p><p className="text-xl font-semibold text-rose-700">{rs(sum("duePaise"))}</p></div>
                </div>
            )}

            {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</p>}

            <section className="ui-card overflow-hidden">
                {items === null ? (
                    <div className="flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
                ) : items.length === 0 ? (
                    <p className="ui-empty">{q.trim() ? t("bill.noMatch") : t("bill.none")}</p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {items.map((i) => (
                            <li key={i.id}>
                                <Link href={`/hospital/clinic/billing/${i.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-slate-50">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm"><span className="font-medium text-slate-900">{i.patientName}</span> <span className="text-xs text-slate-500">{i.patientCode}</span></p>
                                        <p className="text-xs text-slate-500">{i.invoiceNumber} · {q.trim() ? new Date(i.invoiceDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : fmtTime(i.invoiceDate)}{i.doctorName ? ` · Dr. ${i.doctorName}` : ""}</p>
                                    </div>
                                    <span className={`ui-badge ${STATUS_STYLE[i.status]}`}>{t(`bill.status.${i.status}`)}</span>
                                    <span className="w-28 text-right">
                                        <span className="block text-sm font-semibold text-slate-900">{rs(i.totalPaise)}</span>
                                        {i.duePaise > 0 && i.status !== "cancelled" && <span className="block text-xs font-medium text-rose-600">{t("bill.dueAmount", { amount: rs(i.duePaise) })}</span>}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
                {more && <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">{t("bill.more")}</p>}
            </section>
        </div>
    );
}
