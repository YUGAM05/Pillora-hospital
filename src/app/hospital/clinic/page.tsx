"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, ChevronLeft, ChevronRight, FilePlus2, Loader2, Receipt, RefreshCw, UserPlus } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan, useClinic } from "./ClinicContext";
import { DoctorOption, errMsg, isoDay, typingInField } from "./patients/shared";
import { QueueItem, QueueStatus, addDays, fmtDayLabel, fmtTime } from "./queue/shared";
import { BookDialog, LinkPatientDialog, WalkInDialog } from "./queue/Dialogs";

const STATUS_STYLE: Record<QueueStatus, string> = {
    booked: "bg-slate-100 text-slate-700",
    arrived: "bg-amber-100 text-amber-800",
    consulting: "bg-blue-100 text-blue-800",
    done: "bg-emerald-100 text-emerald-800",
    no_show: "bg-rose-100 text-rose-700",
    cancelled: "bg-slate-100 text-slate-400",
};
const ORDER: QueueStatus[] = ["booked", "arrived", "consulting", "done", "no_show", "cancelled"];
const REFRESH_MS = 15000;

interface Move { to: QueueStatus; label: string; primary?: boolean; danger?: boolean }

/** One main action per row, plus the less common ones. */
const movesFor = (i: QueueItem, isPast: boolean): Move[] => {
    switch (i.status) {
        case "booked": return [
            { to: "arrived", label: "queue.act.arrived", primary: true },
            ...(isPast ? [{ to: "no_show" as QueueStatus, label: "queue.act.noShow" }] : []),
            { to: "cancelled", label: "queue.act.cancel", danger: true },
        ];
        case "arrived": return [
            { to: "consulting", label: "queue.act.consulting", primary: true },
            { to: "done", label: "queue.act.done" },
            { to: "booked", label: "queue.act.undoArrived" },
            { to: "cancelled", label: "queue.act.cancel", danger: true },
        ];
        case "consulting": return [
            { to: "done", label: "queue.act.done", primary: true },
            { to: "arrived", label: "queue.act.backToWaiting" },
        ];
        case "done": return [{ to: "consulting", label: "queue.act.reopen" }];
        case "no_show": return [{ to: "arrived", label: "queue.act.arrived", primary: true }, { to: "booked", label: "queue.act.undoNoShow" }];
        default: return [];
    }
};

const SOURCE_LABEL: Record<string, string> = { walk_in: "queue.src.walkIn", ai_call: "queue.src.aiCall", staff: "queue.src.desk", online: "queue.src.online" };

export default function TodayPage() {
    const me = useClinic();
    const can = useCan();
    const today = isoDay();
    const [day, setDay] = useState(today);
    const [doctorId, setDoctorId] = useState(me.role === "doctor" && me.doctorId ? me.doctorId : "");
    const [doctors, setDoctors] = useState<DoctorOption[]>([]);
    const [items, setItems] = useState<QueueItem[] | null>(null);
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [error, setError] = useState("");
    const [busy, setBusy] = useState<string | null>(null);
    const [dialog, setDialog] = useState<null | "walkIn" | "book" | { link: QueueItem; then?: QueueStatus }>(null);
    const [showFinished, setShowFinished] = useState(false);
    const loadSeq = useRef(0);

    useEffect(() => {
        api.get("/clinic/doctors").then((r) => setDoctors(r.data.items || [])).catch(() => setDoctors([]));
    }, []);

    const load = useCallback(async (quiet = false) => {
        const mine = ++loadSeq.current;
        if (!quiet) setItems(null);
        try {
            const r = await api.get("/clinic/queue", { params: { date: day, ...(doctorId ? { doctorId } : {}) } });
            if (mine !== loadSeq.current) return;
            setItems(r.data.items || []); setCounts(r.data.counts || {}); setError("");
        } catch (e) {
            if (mine !== loadSeq.current) return;
            if (!quiet) setItems([]);
            setError(errMsg(e));
        }
    }, [day, doctorId]);

    useEffect(() => { load(); }, [load]);

    // Today's list refreshes itself while the tab is visible and no dialog is open.
    useEffect(() => {
        if (day !== today || dialog) return;
        const id = setInterval(() => { if (document.visibilityState === "visible") load(true); }, REFRESH_MS);
        return () => clearInterval(id);
    }, [day, today, dialog, load]);

    // W = walk-in, B = book (when not typing).
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (dialog || typingInField(e) || e.ctrlKey || e.metaKey || e.altKey) return;
            const k = e.key.toLowerCase();
            if (k === "w") { e.preventDefault(); setDialog("walkIn"); }
            else if (k === "b") { e.preventDefault(); setDialog("book"); }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [dialog]);

    const router = useRouter();
    // One click from the queue to the visit's prescription (opens the draft or starts one).
    const openRx = async (i: QueueItem) => {
        setBusy(i.id); setError("");
        try {
            const r = await api.post(`/clinic/visits/${i.visitId}/prescriptions`);
            router.push(`/hospital/clinic/rx/${r.data.id}`);
        } catch (e) { setError(errMsg(e)); setBusy(null); }
    };
    const mayRx = (i: QueueItem) => !!i.visitId && can("prescriptionWrite") && (i.status === "consulting" || i.status === "done")
        && (me.role !== "doctor" || (!!me.doctorId && i.doctorId === me.doctorId));

    const move = async (i: QueueItem, to: QueueStatus) => {
        let reason: string | undefined;
        if (to === "cancelled") {
            const r = window.prompt(t("queue.cancelPrompt", { name: i.patientName }), "");
            if (r === null) return;
            reason = r.trim() || undefined;
        }
        setBusy(i.id); setError("");
        try {
            await api.post(`/clinic/appointments/${i.id}/status`, { status: to, ...(reason ? { reason } : {}) });
            await load(true);
        } catch (e: any) {
            if (e?.response?.data?.code === "NEEDS_PATIENT") setDialog({ link: i, then: to });
            else setError(errMsg(e));
        } finally { setBusy(null); }
    };

    const afterLink = async () => {
        const d = dialog;
        setDialog(null);
        if (d && typeof d === "object" && d.then) await move({ ...d.link, patientRecordId: "linked" }, d.then);
        else await load(true);
    };

    const groups = useMemo(() => {
        const list = items || [];
        const byToken = (a: QueueItem, b: QueueItem) => (a.token ?? 9999) - (b.token ?? 9999) || a.slotTime.localeCompare(b.slotTime);
        return {
            consulting: list.filter((i) => i.status === "consulting"),
            arrived: list.filter((i) => i.status === "arrived").sort(byToken),
            booked: list.filter((i) => i.status === "booked"),
            finished: list.filter((i) => ["done", "no_show", "cancelled"].includes(i.status)),
        };
    }, [items]);

    const now = Date.now();
    const showDoctor = !doctorId && doctors.length > 1;

    const renderRow = (i: QueueItem) => {
        const moves = movesFor(i, new Date(i.slotTime).getTime() < now);
        const primary = moves.find((m) => m.primary);
        const rest = moves.filter((m) => !m.primary);
        const nameCell = i.patientRecordId && can("patientDemographics")
            ? <Link href={`/hospital/clinic/patients/${i.patientRecordId}`} className="font-medium text-slate-900 hover:text-blue-700 hover:underline">{i.patientName}</Link>
            : <span className="font-medium text-slate-900">{i.patientName}</span>;
        return (
            <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base font-bold ${i.token ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-400"}`} title={t("queue.tokenNumber")}>
                    {i.token ?? "–"}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 text-sm">
                        {nameCell}
                        {i.patientCode && <span className="text-xs text-slate-500">{i.patientCode}</span>}
                        {!i.patientRecordId && <button type="button" className="text-xs font-medium text-amber-700 underline" onClick={() => setDialog({ link: i })}>{t("queue.linkRecord")}</button>}
                    </p>
                    <p className="text-xs text-slate-500">
                        {fmtTime(i.slotTime)}
                        {showDoctor && ` · Dr. ${i.doctorName}`}
                        {i.patientPhone && ` · ${i.patientPhone}`}
                        {` · ${t(SOURCE_LABEL[i.source] || "queue.src.online")}`}
                        {i.balanceDue > 0 && <span className="ml-1 font-medium text-rose-600">· {t("queue.due", { amount: i.balanceDue })}</span>}
                    </p>
                </div>
                <span className={`ui-badge ${STATUS_STYLE[i.status]}`}>{t(`queue.status.${i.status}`)}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                    {i.visitId && i.patientRecordId && can("clinicalRead") && (
                        <Link href={`/hospital/clinic/patients/${i.patientRecordId}`} className="ui-btn-soft ui-btn-sm">{t("queue.openVisit")}</Link>
                    )}
                    {mayRx(i) && (
                        <button type="button" disabled={busy === i.id} onClick={() => openRx(i)} className="ui-btn-soft ui-btn-sm"><FilePlus2 className="h-3.5 w-3.5" /> {t("rx.short")}</button>
                    )}
                    {i.patientRecordId && can("billing") && ["arrived", "consulting", "done"].includes(i.status) && (i.paymentStatus !== "paid" || i.balanceDue > 0) && (
                        <Link href={`/hospital/clinic/billing/new?appointmentId=${i.id}`} className="ui-btn-soft ui-btn-sm"><Receipt className="h-3.5 w-3.5" /> {t("bill.short")}</Link>
                    )}
                    {rest.map((m) => (
                        <button key={m.to} type="button" disabled={busy === i.id} onClick={() => move(i, m.to)}
                            className={`ui-btn-sm ${m.danger ? "ui-btn-soft text-rose-600" : "ui-btn-soft"}`}>{t(m.label)}</button>
                    ))}
                    {primary && (
                        <button type="button" disabled={busy === i.id} onClick={() => move(i, primary.to)} className="ui-btn-primary ui-btn-sm min-w-[7.5rem]">
                            {busy === i.id ? <Loader2 className="h-4 w-4 animate-spin" /> : t(primary.label)}
                        </button>
                    )}
                </div>
            </li>
        );
    };

    const renderSection = (title: string, list: QueueItem[], empty?: string) => (
        <section className="ui-card overflow-hidden">
            <h2 className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-900">{title} <span className="font-normal text-slate-400">({list.length})</span></h2>
            {list.length ? <ul className="divide-y divide-slate-100">{list.map(renderRow)}</ul>
                : <p className="px-4 py-4 text-sm text-slate-400">{empty || t("queue.none")}</p>}
        </section>
    );

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
                <div className="mr-auto">
                    <h1 className="ui-title">{day === today ? t("nav.today") : fmtDayLabel(day)}</h1>
                    <p className="ui-subtitle">{t("queue.subtitle")}</p>
                </div>
                <div className="flex items-center gap-1">
                    <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setDay(addDays(day, -1))} aria-label={t("queue.prevDay")}><ChevronLeft className="h-4 w-4" /></button>
                    <input type="date" className="ui-input w-40" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label={t("queue.date")} />
                    <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setDay(addDays(day, 1))} aria-label={t("queue.nextDay")}><ChevronRight className="h-4 w-4" /></button>
                    {day !== today && <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setDay(today)}>{t("nav.today")}</button>}
                </div>
                <select className="ui-input w-48" value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label={t("queue.doctor")}>
                    <option value="">{t("queue.allDoctors")}</option>
                    {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name}</option>)}
                </select>
                <button type="button" className="ui-btn-secondary" onClick={() => setDialog("book")}><CalendarPlus className="h-4 w-4" /> {t("queue.book")} <kbd className="ml-1 text-[10px] text-slate-400">B</kbd></button>
                <button type="button" className="ui-btn-primary" onClick={() => setDialog("walkIn")}><UserPlus className="h-4 w-4" /> {t("queue.walkIn")} <kbd className="ml-1 text-[10px] text-blue-200">W</kbd></button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                {ORDER.map((s) => (
                    <span key={s} className={`ui-badge ${STATUS_STYLE[s]}`}>{t(`queue.status.${s}`)} · {counts[s] || 0}</span>
                ))}
                <button type="button" className="ml-auto text-xs text-slate-500 hover:text-slate-800" onClick={() => load(true)}>
                    <RefreshCw className="mr-1 inline h-3 w-3" />{day === today ? t("queue.autoRefresh") : t("queue.refresh")}
                </button>
            </div>

            {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</p>}

            {items === null ? (
                <div className="ui-card flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
            ) : (
                <>
                    {groups.consulting.length > 0 && renderSection(t("queue.group.consulting"), groups.consulting)}
                    {renderSection(t("queue.group.waiting"), groups.arrived, t("queue.emptyWaiting"))}
                    {renderSection(t("queue.group.booked"), groups.booked, t("queue.emptyBooked"))}
                    {groups.finished.length > 0 && (
                        showFinished ? renderSection(t("queue.group.finished"), groups.finished)
                            : <button type="button" className="ui-btn-soft w-full" onClick={() => setShowFinished(true)}>{t("queue.showFinished", { n: groups.finished.length })}</button>
                    )}
                </>
            )}

            {dialog === "walkIn" && <WalkInDialog doctors={doctors} defaultDoctorId={doctorId} onClose={() => setDialog(null)} onDone={() => { setDialog(null); setDay(today); load(true); }} />}
            {dialog === "book" && <BookDialog doctors={doctors} defaultDoctorId={doctorId} defaultDate={day} onClose={() => setDialog(null)} onDone={(d) => { setDialog(null); if (d === day) load(true); else setDay(d); }} />}
            {dialog && typeof dialog === "object" && <LinkPatientDialog item={dialog.link} onClose={() => setDialog(null)} onDone={afterLink} />}
        </div>
    );
}
