"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useClinic } from "../ClinicContext";
import { DoctorOption, errMsg, isoDay } from "../patients/shared";
import { addDays, fmtDayLabel } from "../queue/shared";
import { rs } from "../billing/shared";

interface Bucket { inPaise: number; outPaise: number; netPaise: number; count: number }
interface Report {
    from: string; to: string; total: Bucket; truncated: boolean;
    billed: { count: number; cancelled: number; totalPaise: number; discountPaise: number; taxPaise: number; duePaise: number };
    byMode: (Bucket & { mode: string })[]; byDoctor: (Bucket & { doctorId: string | null; name: string })[]; byDay: (Bucket & { date: string })[];
}
type Preset = "today" | "yesterday" | "week" | "month" | "lastMonth" | "custom";

const rangeFor = (p: Preset, today: string): [string, string] => {
    const [y, m] = today.split("-").map(Number);
    const first = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}-01`;
    switch (p) {
        case "yesterday": { const d = addDays(today, -1); return [d, d]; }
        case "week": return [addDays(today, -6), today];
        case "month": return [first(y, m), today];
        case "lastMonth": { const py = m === 1 ? y - 1 : y; const pm = m === 1 ? 12 : m - 1; return [first(py, pm), addDays(first(y, m), -1)]; }
        default: return [today, today];
    }
};

/** Daily collections: money in and out, by payment mode, doctor and day. CSV opens in Excel. */
export default function ReportsPage() {
    const me = useClinic();
    const isDoctor = me.role === "doctor";
    const today = isoDay();
    const [preset, setPreset] = useState<Preset>("today");
    const [[from, to], setRange] = useState<[string, string]>([today, today]);
    const [doctorId, setDoctorId] = useState("");
    const [doctors, setDoctors] = useState<DoctorOption[]>([]);
    const [r, setR] = useState<Report | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [downloading, setDownloading] = useState(false);

    useEffect(() => { if (!isDoctor) api.get("/clinic/doctors").then((x) => setDoctors(x.data.items || [])).catch(() => {}); }, [isDoctor]);

    const params = useCallback(() => ({ from, to, ...(doctorId ? { doctorId } : {}) }), [from, to, doctorId]);
    useEffect(() => {
        setLoading(true); setError("");
        api.get("/clinic/reports/collections", { params: params() })
            .then((x) => setR(x.data)).catch((e) => { setError(errMsg(e)); setR(null); }).finally(() => setLoading(false));
    }, [params]);

    const choose = (p: Preset) => { setPreset(p); if (p !== "custom") setRange(rangeFor(p, today)); };

    const download = async () => {
        setDownloading(true); setError("");
        try {
            const x = await api.get("/clinic/reports/collections.csv", { params: params(), responseType: "blob" });
            const url = URL.createObjectURL(x.data);
            const a = document.createElement("a");
            a.href = url; a.download = `collections-${from}${to !== from ? `-to-${to}` : ""}.csv`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30_000);
        } catch (e: any) {
            let msg = t("clinic.loadFailed");
            try { msg = JSON.parse(await e?.response?.data?.text?.())?.message || msg; } catch { /* keep generic */ }
            setError(msg);
        } finally { setDownloading(false); }
    };

    const table = (title: string, rows: { key: string; label: string; b: Bucket }[]) => (
        <section className="ui-card overflow-hidden">
            <h2 className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-900">{title}</h2>
            {rows.length === 0 ? <p className="ui-empty">{t("rep.nothing")}</p> : (
                <table className="w-full text-sm">
                    <thead><tr>
                        <th className="ui-th text-left" />
                        <th className="ui-th text-right">{t("rep.in")}</th>
                        <th className="ui-th text-right">{t("rep.out")}</th>
                        <th className="ui-th text-right">{t("rep.net")}</th>
                    </tr></thead>
                    <tbody>
                        {rows.map((x) => (
                            <tr key={x.key} className="border-t border-slate-100">
                                <td className="ui-td font-medium text-slate-900">{x.label}</td>
                                <td className="ui-td text-right">{rs(x.b.inPaise)}</td>
                                <td className="ui-td text-right text-rose-600">{x.b.outPaise ? `-${rs(x.b.outPaise)}` : "–"}</td>
                                <td className="ui-td text-right font-semibold">{rs(x.b.netPaise)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </section>
    );

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
                <div className="mr-auto">
                    <h1 className="ui-title">{t("nav.reports")}</h1>
                    <p className="ui-subtitle">{isDoctor ? t("rep.subtitleDoctor") : t("rep.subtitle")}</p>
                </div>
                <button type="button" className="ui-btn-secondary" disabled={downloading} onClick={download}>
                    {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {t("rep.csv")}
                </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <div className="ui-segmented flex-wrap">
                    {(["today", "yesterday", "week", "month", "lastMonth", "custom"] as Preset[]).map((p) => (
                        <button key={p} type="button" className={`ui-segment ${preset === p ? "ui-segment-active" : ""}`} onClick={() => choose(p)}>{t(`rep.preset.${p}`)}</button>
                    ))}
                </div>
                {preset === "custom" && (
                    <>
                        <input type="date" className="ui-input w-40" value={from} max={to} onChange={(e) => e.target.value && setRange([e.target.value, to])} aria-label={t("rep.from")} />
                        <span className="text-slate-400">–</span>
                        <input type="date" className="ui-input w-40" value={to} min={from} onChange={(e) => e.target.value && setRange([from, e.target.value])} aria-label={t("rep.to")} />
                    </>
                )}
                {!isDoctor && doctors.length > 1 && (
                    <select className="ui-input w-48" value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label={t("queue.doctor")}>
                        <option value="">{t("queue.allDoctors")}</option>
                        {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name}</option>)}
                    </select>
                )}
            </div>

            {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</p>}

            {loading && !r ? <div className="ui-card flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div> : r && (
                <>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="ui-card p-4"><p className="ui-hint">{t("rep.collected")}</p><p className="text-2xl font-semibold text-slate-900">{rs(r.total.netPaise)}</p>
                            <p className="ui-hint">{r.total.outPaise ? t("rep.afterRefunds", { amount: rs(r.total.outPaise) }) : t("rep.nPayments", { n: r.total.count })}</p></div>
                        <div className="ui-card p-4"><p className="ui-hint">{t("rep.billed")}</p><p className="text-2xl font-semibold text-slate-900">{rs(r.billed.totalPaise)}</p><p className="ui-hint">{t("bill.nBills", { n: r.billed.count })}{r.billed.cancelled ? ` · ${t("rep.nCancelled", { n: r.billed.cancelled })}` : ""}</p></div>
                        <div className="ui-card p-4"><p className="ui-hint">{t("rep.stillDue")}</p><p className="text-2xl font-semibold text-rose-700">{rs(r.billed.duePaise)}</p><p className="ui-hint">{t("rep.onTheseBills")}</p></div>
                        <div className="ui-card p-4"><p className="ui-hint">{t("rep.discounts")}</p><p className="text-2xl font-semibold text-slate-900">{rs(r.billed.discountPaise)}</p>{r.billed.taxPaise > 0 && <p className="ui-hint">GST {rs(r.billed.taxPaise)}</p>}</div>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                        {table(t("rep.byMode"), r.byMode.map((m) => ({ key: m.mode, label: t(`bill.mode.${m.mode}`), b: m })))}
                        {table(t("rep.byDoctor"), r.byDoctor.map((d) => ({ key: d.doctorId || "none", label: d.doctorId ? `Dr. ${d.name}` : t("bill.noDoctor"), b: d })))}
                    </div>
                    {r.byDay.length > 1 && table(t("rep.byDay"), r.byDay.map((d) => ({ key: d.date, label: fmtDayLabel(d.date), b: d })))}
                    {r.truncated && <p className="ui-hint">{t("rep.truncated")}</p>}
                </>
            )}
        </div>
    );
}
