"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Search, UserPlus } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { PatientSummary, ageSex } from "../patients/shared";

/** Status names on screen (the server maps them to the stored ones). */
export type QueueStatus = "booked" | "arrived" | "consulting" | "done" | "no_show" | "cancelled";

export interface QueueItem {
    id: string; status: QueueStatus; slotTime: string; token: number | null;
    doctorId: string; doctorName: string; patientName: string; patientPhone: string;
    patientRecordId: string | null; patientCode: string | null; visitId: string | null;
    source: string; paymentStatus?: string; balanceDue: number;
    checkedInAt: string | null; consultStartedAt: string | null; completedAt: string | null;
}

export interface SlotOption { id: string; start: string; end: string; left: number; capacity: number }

const IST = "Asia/Kolkata";
export const fmtTime = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: IST }) : "—";

export const fmtDayLabel = (day: string) =>
    new Date(`${day}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", timeZone: IST });

/** "YYYY-MM-DD" + n days. */
export const addDays = (day: string, n: number) => {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};

/** Last 10 digits of a phone, for searching. */
export const phoneDigits = (p: string) => (p || "").replace(/\D/g, "").slice(-10);

/**
 * Type a name, mobile or patient ID; arrow keys + Enter pick.
 * "New patient" hands over to the register dialog with what was typed.
 */
export function PatientPicker({ initial = "", onPick, onNew, autoFocus = true }: {
    initial?: string; onPick: (p: PatientSummary) => void; onNew: (typed: string) => void; autoFocus?: boolean;
}) {
    const [q, setQ] = useState(initial);
    const [items, setItems] = useState<PatientSummary[]>([]);
    const [loading, setLoading] = useState(false);
    const [active, setActive] = useState(0);
    const seq = useRef(0);

    useEffect(() => {
        const term = q.trim();
        if (term.length < 2) { setItems([]); return; }
        const mine = ++seq.current;
        setLoading(true);
        const timer = setTimeout(async () => {
            try {
                const r = await api.get("/clinic/patients", { params: { q: term } });
                if (mine === seq.current) { setItems(r.data.items || []); setActive(0); }
            } catch { if (mine === seq.current) setItems([]); }
            finally { if (mine === seq.current) setLoading(false); }
        }, 250);
        return () => clearTimeout(timer);
    }, [q]);

    const onKey = (e: React.KeyboardEvent) => {
        if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
        else if (e.key === "Enter") {
            e.preventDefault();
            if (items[active]) onPick(items[active]);
            else if (q.trim().length >= 2 && !loading) onNew(q.trim());
        }
    };

    return (
        <div className="space-y-2">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className="ui-input pl-9" autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
                    placeholder={t("queue.findPatient")} aria-label={t("queue.findPatient")} />
                {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />}
            </div>
            {items.length > 0 && (
                <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200" role="listbox">
                    {items.map((p, i) => (
                        <li key={p.id} role="option" aria-selected={i === active}>
                            <button type="button" onClick={() => onPick(p)} onMouseEnter={() => setActive(i)}
                                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${i === active ? "bg-blue-50" : "bg-white"}`}>
                                <span className="min-w-0">
                                    <span className="font-medium text-slate-900">{p.name}</span>
                                    <span className="ml-2 text-xs text-slate-500">{ageSex(p)}</span>
                                </span>
                                <span className="shrink-0 text-xs text-slate-500">{p.code}{p.mobile ? ` · ${p.mobile}` : ""}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {q.trim().length >= 2 && !loading && items.length === 0 && <p className="ui-hint">{t("queue.noMatch")}</p>}
            <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => onNew(q.trim())}>
                <UserPlus className="h-4 w-4" /> {t("queue.newPatient")}
            </button>
        </div>
    );
}

/** A form prefill for the register dialog from what was typed in the picker. */
export const prefillFrom = (typed: string): { name?: string; mobile?: string } => {
    if (!typed) return {};
    const digits = typed.replace(/\D/g, "");
    if (digits.length >= 10 && digits.length === typed.replace(/[\s+-]/g, "").length) return { mobile: digits.slice(-10) };
    if (/^p-?\d+$/i.test(typed)) return {};
    return { name: typed };
};
