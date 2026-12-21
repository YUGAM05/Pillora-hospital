"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Copy, Loader2, Plus, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { errMsg, fmtDate, isoDay } from "../patients/shared";
import { addDays, fmtTime } from "../queue/shared";
import RxDetails from "./RxDetails";

interface Session { start: string; end: string }
interface Day { weekday: number; sessions: Session[] }
interface Schedule { slotMinutes: number; capacity: number; bookingDays: number; active: boolean; days: Day[]; lastSyncAt?: string | null }
interface Leave { id: string; from: string; to: string; reason: string }
interface DoctorRow { doctorId: string; name: string; specialty?: string; schedule: Schedule | null; leaves: Leave[] }
interface SyncResult {
    created: number; removed: number; skipped?: "BUSY" | "NO_SCHEDULE" | "SUBSCRIPTION"; until?: string | null;
    attention: { id: string; slotTime: string; patientName: string; reason: "leave" | "hours" }[];
}

// Monday first, as clinics read a week.
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const SLOT_CHOICES = [5, 10, 15, 20, 30, 45, 60];

const summary = (s: Schedule | null) => {
    if (!s) return t("sched.notSet");
    if (!s.active) return t("sched.paused");
    const days = WEEK.filter((w) => s.days.some((d) => d.weekday === w && d.sessions.length)).map((w) => t(`sched.wd.${w}`));
    return `${days.join(", ") || t("sched.noDays")} · ${t("sched.minutesEach", { n: s.slotMinutes })}`;
};

export default function SchedulesPage() {
    const [rows, setRows] = useState<DoctorRow[] | null>(null);
    const [error, setError] = useState("");
    const [doctorId, setDoctorId] = useState("");

    const loadList = useCallback(async () => {
        try {
            const r = await api.get("/clinic/schedules");
            const items: DoctorRow[] = r.data.items || [];
            setRows(items);
            setDoctorId((cur) => cur || items[0]?.doctorId || "");
        } catch (e) { setError(errMsg(e)); setRows([]); }
    }, []);
    useEffect(() => { loadList(); }, [loadList]);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="ui-title">{t("sched.title")}</h1>
                <p className="ui-subtitle">{t("sched.subtitle")}</p>
            </div>
            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            {rows === null ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : rows.length === 0 ? (
                <p className="ui-card p-5 text-sm text-slate-500">{t("sched.noDoctors")}</p>
            ) : (
                <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
                    <ul className="ui-card divide-y divide-slate-100 self-start overflow-hidden">
                        {rows.map((d) => (
                            <li key={d.doctorId}>
                                <button type="button" onClick={() => setDoctorId(d.doctorId)}
                                    className={`w-full px-4 py-3 text-left ${doctorId === d.doctorId ? "bg-blue-50" : "hover:bg-slate-50"}`}>
                                    <p className="text-sm font-medium text-slate-900">Dr. {d.name}</p>
                                    <p className="text-xs text-slate-500">{summary(d.schedule)}</p>
                                    {d.leaves.length > 0 && <p className="text-xs text-amber-700">{t("sched.leavesCount", { n: d.leaves.length })}</p>}
                                </button>
                            </li>
                        ))}
                    </ul>
                    {doctorId && <Editor key={doctorId} doctorId={doctorId} onSaved={loadList} />}
                </div>
            )}
        </div>
    );
}

function SyncNote({ sync, bookingDays }: { sync: SyncResult; bookingDays: number }) {
    // The plan's end only matters when it cuts the booking window short.
    const planCut = !!sync.until && sync.until < addDays(isoDay(), bookingDays);
    return (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
            {sync.skipped === "SUBSCRIPTION" ? <p className="text-amber-800">{t("sched.sync.subscription")}</p>
                : sync.skipped === "BUSY" ? <p className="text-amber-800">{t("sched.sync.busy")}</p>
                    : sync.skipped === "NO_SCHEDULE" ? null
                        : <p className="flex items-center gap-1.5 text-emerald-800"><Check className="h-4 w-4" />{t("sched.sync.done", { created: sync.created, removed: sync.removed })}{planCut ? ` ${t("sched.sync.until", { date: fmtDate(sync.until) })}` : ""}</p>}
            {sync.attention.length > 0 && (
                <div className="rounded-lg bg-amber-50 p-2 text-amber-900">
                    <p className="flex items-center gap-1.5 font-medium"><AlertTriangle className="h-4 w-4" />{t("sched.sync.attention", { n: sync.attention.length })}</p>
                    <ul className="mt-1 space-y-0.5 text-xs">
                        {sync.attention.slice(0, 20).map((a) => (
                            <li key={a.id}>{fmtDate(a.slotTime)} {fmtTime(a.slotTime)} · {a.patientName} · {t(`sched.sync.reason.${a.reason}`)}</li>
                        ))}
                    </ul>
                    <p className="mt-1 text-xs">{t("sched.sync.attentionHint")} <Link className="underline" href="/hospital/clinic">{t("nav.today")}</Link></p>
                </div>
            )}
        </div>
    );
}

function Editor({ doctorId, onSaved }: { doctorId: string; onSaved: () => void }) {
    const [s, setS] = useState<Schedule | null>(null);
    const [isNew, setIsNew] = useState(false);
    const [leaves, setLeaves] = useState<Leave[]>([]);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [sync, setSync] = useState<SyncResult | null>(null);
    const [leaveForm, setLeaveForm] = useState({ from: isoDay(), to: isoDay(), reason: "" });

    useEffect(() => {
        api.get(`/clinic/schedules/${doctorId}`).then((r) => {
            setIsNew(!r.data.schedule);
            setS(r.data.schedule || r.data.suggested);
            setLeaves(r.data.leaves || []);
        }).catch((e) => setError(errMsg(e)));
    }, [doctorId]);

    if (!s) return <section className="ui-card p-5">{error ? <p className="text-sm text-rose-600">{error}</p> : <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}</section>;

    const set = (patch: Partial<Schedule>) => { setSync(null); setS({ ...s, ...patch }); };
    const sessionsOf = (w: number) => s.days.find((d) => d.weekday === w)?.sessions || [];
    const setSessions = (w: number, sessions: Session[]) =>
        set({ days: [...s.days.filter((d) => d.weekday !== w), { weekday: w, sessions }].filter((d) => d.sessions.length).sort((a, b) => a.weekday - b.weekday) });
    const copyMonday = () => {
        const mon = sessionsOf(1);
        set({ days: [1, 2, 3, 4, 5, 6].map((w) => ({ weekday: w, sessions: mon.map((x) => ({ ...x })) })).filter((d) => d.sessions.length).concat(s.days.filter((d) => d.weekday === 0)) });
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true); setError(""); setSync(null);
        try {
            const r = await api.put(`/clinic/schedules/${doctorId}`, s);
            setS(r.data.schedule); setIsNew(false); setSync(r.data.sync); onSaved();
        } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
    };

    const addLeave = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(""); setSync(null);
        try {
            const r = await api.post(`/clinic/schedules/${doctorId}/leaves`, leaveForm);
            setLeaves((l) => [...l, r.data.leave].sort((a, b) => a.from.localeCompare(b.from)));
            setSync(r.data.sync); setLeaveForm({ ...leaveForm, reason: "" }); onSaved();
        } catch (err) { setError(errMsg(err)); }
    };

    const removeLeave = async (l: Leave) => {
        if (!window.confirm(t("sched.removeLeaveConfirm", { from: fmtDate(l.from), to: fmtDate(l.to) }))) return;
        setError(""); setSync(null);
        try {
            const r = await api.delete(`/clinic/leaves/${l.id}`);
            setLeaves((x) => x.filter((y) => y.id !== l.id)); setSync(r.data.sync); onSaved();
        } catch (err) { setError(errMsg(err)); }
    };

    return (
        <div className="space-y-4">
            <form onSubmit={save} className="ui-card space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">{t("sched.weekly")}</h2>
                    {isNew && <span className="ui-badge bg-amber-100 text-amber-800">{t("sched.suggested")}</span>}
                </div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div>
                        <label className="ui-label" htmlFor="slotMin">{t("sched.slotMinutes")}</label>
                        <select id="slotMin" className="ui-input" value={s.slotMinutes} onChange={(e) => set({ slotMinutes: Number(e.target.value) })}>
                            {(SLOT_CHOICES.includes(s.slotMinutes) ? SLOT_CHOICES : [...SLOT_CHOICES, s.slotMinutes].sort((a, b) => a - b)).map((n) => <option key={n} value={n}>{t("sched.minutes", { n })}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="ui-label" htmlFor="cap">{t("sched.capacity")}</label>
                        <input id="cap" type="number" min={1} max={100} className="ui-input" value={s.capacity} onChange={(e) => set({ capacity: Number(e.target.value) })} />
                    </div>
                    <div>
                        <label className="ui-label" htmlFor="ahead">{t("sched.bookingDays")}</label>
                        <input id="ahead" type="number" min={1} max={90} className="ui-input" value={s.bookingDays} onChange={(e) => set({ bookingDays: Number(e.target.value) })} />
                    </div>
                    <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-800">
                        <input type="checkbox" className="h-4 w-4" checked={s.active} onChange={(e) => set({ active: e.target.checked })} /> {t("sched.active")}
                    </label>
                </div>
                <p className="ui-hint">{t("sched.capacityHint")}</p>

                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {WEEK.map((w) => {
                        const list = sessionsOf(w);
                        return (
                            <div key={w} className="flex flex-wrap items-center gap-2 px-3 py-2">
                                <span className="w-12 text-sm font-medium text-slate-700">{t(`sched.wd.${w}`)}</span>
                                {list.length === 0 && <span className="text-sm text-slate-400">{t("sched.closed")}</span>}
                                {list.map((x, i) => (
                                    <span key={i} className="flex items-center gap-1 rounded-lg bg-slate-50 px-1.5 py-1">
                                        <input type="time" className="ui-input h-8 w-28 py-0" value={x.start} aria-label={t("sched.from")}
                                            onChange={(e) => setSessions(w, list.map((y, j) => (j === i ? { ...y, start: e.target.value } : y)))} />
                                        <span className="text-slate-400">–</span>
                                        <input type="time" className="ui-input h-8 w-28 py-0" value={x.end} aria-label={t("sched.to")}
                                            onChange={(e) => setSessions(w, list.map((y, j) => (j === i ? { ...y, end: e.target.value } : y)))} />
                                        <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setSessions(w, list.filter((_, j) => j !== i))} aria-label={t("sched.removeSession")}><Trash2 className="h-3.5 w-3.5" /></button>
                                    </span>
                                ))}
                                {list.length < 4 && (
                                    <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setSessions(w, [...list, list.length ? { start: "17:00", end: "20:00" } : { start: "10:00", end: "13:00" }])}>
                                        <Plus className="h-3.5 w-3.5" /> {t("sched.addSession")}
                                    </button>
                                )}
                                {w === 1 && list.length > 0 && (
                                    <button type="button" className="ml-auto text-xs text-blue-700 hover:underline" onClick={copyMonday}><Copy className="mr-1 inline h-3 w-3" />{t("sched.copyMonday")}</button>
                                )}
                            </div>
                        );
                    })}
                </div>
                <p className="ui-hint">{t("sched.breakHint")}</p>
                <div className="flex items-center gap-3">
                    <button type="submit" className="ui-btn-primary" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("sched.save")}</button>
                    {s.lastSyncAt && !sync && <span className="text-xs text-slate-500">{t("sched.lastSync", { at: fmtDate(s.lastSyncAt) })}</span>}
                </div>
            </form>

            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            {sync && <SyncNote sync={sync} bookingDays={s.bookingDays} />}

            <section className="ui-card space-y-3 p-5">
                <h2 className="text-sm font-semibold text-slate-900">{t("sched.leaves")}</h2>
                {leaves.length === 0 ? <p className="text-sm text-slate-400">{t("sched.noLeaves")}</p> : (
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {leaves.map((l) => (
                            <li key={l.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                                <span>{fmtDate(l.from)}{l.to !== l.from ? ` – ${fmtDate(l.to)}` : ""}{l.reason ? <span className="text-slate-500"> · {l.reason}</span> : null}</span>
                                <button type="button" className="ui-btn-soft ui-btn-sm text-rose-600" onClick={() => removeLeave(l)}>{t("sched.removeLeave")}</button>
                            </li>
                        ))}
                    </ul>
                )}
                <form onSubmit={addLeave} className="flex flex-wrap items-end gap-2">
                    <div>
                        <label className="ui-label" htmlFor="lv-from">{t("sched.from")}</label>
                        <input id="lv-from" type="date" className="ui-input" min={isoDay()} value={leaveForm.from}
                            onChange={(e) => setLeaveForm({ ...leaveForm, from: e.target.value, to: leaveForm.to < e.target.value ? e.target.value : leaveForm.to })} />
                    </div>
                    <div>
                        <label className="ui-label" htmlFor="lv-to">{t("sched.to")}</label>
                        <input id="lv-to" type="date" className="ui-input" min={leaveForm.from} value={leaveForm.to} onChange={(e) => setLeaveForm({ ...leaveForm, to: e.target.value })} />
                    </div>
                    <div className="min-w-[12rem] flex-1">
                        <label className="ui-label" htmlFor="lv-reason">{t("sched.reason")}</label>
                        <input id="lv-reason" className="ui-input" maxLength={120} value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} />
                    </div>
                    <button type="submit" className="ui-btn-secondary">{t("sched.addLeave")}</button>
                </form>
                <p className="ui-hint">{t("sched.leaveHint")}</p>
            </section>
            <RxDetails doctorId={doctorId} />
        </div>
    );
}
