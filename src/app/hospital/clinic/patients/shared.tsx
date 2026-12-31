"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { t } from "@/i18n";

/** Shapes returned by /api/clinic for patients and visits. */
export interface PatientSummary {
    id: string; code: string; name: string; sex: "male" | "female" | "other"; age: number | null;
    mobile: string | null; lastVisitAt: string | null;
}

export interface PatientFull extends PatientSummary {
    dob: string | null; ageYears: number | null; address: string; abhaNumber: string; abhaAddress: string;
    emergencyContact: { name?: string; relation?: string; phone?: string } | null;
    bloodGroup: string; allergies: string; chronicConditions: string; preferredLanguage: "en" | "hi" | "gu";
    createdAt: string; updatedAt: string;
    consent?: { treatment: boolean; messages: boolean };
    counts?: { visits: number; files: number };
    sameMobile?: PatientSummary[];
}

export interface Vitals {
    bpSystolic?: number; bpDiastolic?: number; pulse?: number; tempF?: number; spo2?: number;
    respRate?: number; weightKg?: number; heightCm?: number; bmi?: number;
}

export interface Visit {
    id: string; patientId: string; visitDate: string; doctorId: string | null; doctorName: string | null;
    vitals: Vitals | null; followUpDate: string | null; status: "open" | "closed";
    chiefComplaint?: string; examination?: string; diagnosisText?: string; icd10?: { code: string; title: string }[];
    advice?: string; notes?: string;
}

export interface DoctorOption { id: string; name: string; specialty?: string }

/** The server's message, or a generic one. Never shows raw errors. */
export const errMsg = (e: any) => e?.response?.data?.message || t("clinic.loadFailed");

const IST = "Asia/Kolkata";
export const fmtDate = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: IST }) : "—";
export const fmtDateTime = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: IST }) : "—";

/** "YYYY-MM-DD" for <input type="date"> in India time. */
export const isoDay = (d: Date | string = new Date()) => {
    const x = new Date(new Date(d).getTime() + 5.5 * 3600 * 1000);
    return x.toISOString().slice(0, 10);
};

export const sexShort = (s: string) => t(`patient.sexShort.${s}`);

/** "34 y · F" style label. */
export const ageSex = (p: { age: number | null; sex: string }) =>
    [p.age != null ? t("patient.ageYears", { n: p.age }) : null, sexShort(p.sex)].filter(Boolean).join(" · ");

export const vitalsLine = (v: Vitals | null) => {
    if (!v) return "";
    const parts: string[] = [];
    if (v.bpSystolic && v.bpDiastolic) parts.push(`BP ${v.bpSystolic}/${v.bpDiastolic}`);
    if (v.pulse) parts.push(`${t("vitals.pulseShort")} ${v.pulse}`);
    if (v.tempF) parts.push(`${v.tempF}°F`);
    if (v.spo2) parts.push(`SpO2 ${v.spo2}%`);
    if (v.respRate) parts.push(`RR ${v.respRate}`);
    if (v.weightKg) parts.push(`${v.weightKg} kg`);
    if (v.heightCm) parts.push(`${v.heightCm} cm`);
    if (v.bmi) parts.push(`BMI ${v.bmi}`);
    return parts.join(" · ");
};

/** Simple modal that closes on Escape and on the backdrop. */
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return (
        <div className="ui-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className={`ui-dialog ${wide ? "sm:max-w-3xl" : "sm:max-w-xl"}`} role="dialog" aria-modal="true" aria-label={title}>
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
                    <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
                    <button type="button" className="ui-btn-soft ui-btn-sm" onClick={onClose} aria-label={t("common.close")}><X className="h-4 w-4" /></button>
                </div>
                <div className="overflow-y-auto p-5">{children}</div>
            </div>
        </div>
    );
}

/** True when focus is in a text field (so single-key shortcuts stay out of the way). */
export const typingInField = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    return ["INPUT", "TEXTAREA", "SELECT"].includes(el?.tagName) || !!el?.isContentEditable;
};
