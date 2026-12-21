"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan, useClinic } from "../../ClinicContext";
import { DoctorOption, Visit, Vitals, errMsg, isoDay } from "../shared";

interface Template { id: string; name: string; specialty: string; body: Record<string, string> }
interface Icd { code: string; title: string }

const VITAL_FIELDS: { key: keyof Vitals; label: string; unit?: string; step?: string }[] = [
    { key: "pulse", label: "vitals.pulse", unit: "/min" },
    { key: "tempF", label: "vitals.temp", unit: "°F", step: "0.1" },
    { key: "spo2", label: "vitals.spo2", unit: "%" },
    { key: "respRate", label: "vitals.resp", unit: "/min" },
    { key: "weightKg", label: "vitals.weight", unit: "kg", step: "0.1" },
    { key: "heightCm", label: "vitals.height", unit: "cm", step: "0.1" },
];

const NOTE_FIELDS = ["chiefComplaint", "examination", "diagnosisText", "advice", "notes"] as const;
type NoteField = typeof NOTE_FIELDS[number];

const bmiOf = (w?: string, h?: string) => {
    const kg = Number(w), cm = Number(h);
    if (!kg || !cm) return "";
    return String(Math.round((kg / ((cm / 100) ** 2)) * 10) / 10);
};

const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };

/**
 * New / edit visit. Receptionists get date, doctor and vitals only; doctors get
 * the clinical sections, a notes template picker, ICD-10 search and follow-up.
 */
export default function VisitForm({ patientId, visit, onDone, onCancel }: {
    patientId: string; visit?: Visit; onDone: () => void; onCancel: () => void;
}) {
    const me = useClinic();
    const can = useCan();
    const clinical = can("clinicalWrite");
    const [doctors, setDoctors] = useState<DoctorOption[]>([]);
    const [templates, setTemplates] = useState<Template[]>([]);
    const [visitDate, setVisitDate] = useState(isoDay(visit?.visitDate || new Date()));
    const [doctorId, setDoctorId] = useState(visit?.doctorId || me.doctorId || "");
    const [vitals, setVitals] = useState<Record<string, string>>(() => {
        const v: any = visit?.vitals || {};
        return Object.fromEntries(Object.entries(v).filter(([k]) => k !== "bmi").map(([k, x]) => [k, String(x)]));
    });
    const [notes, setNotes] = useState<Record<NoteField, string>>(() => ({
        chiefComplaint: visit?.chiefComplaint || "", examination: visit?.examination || "", diagnosisText: visit?.diagnosisText || "",
        advice: visit?.advice || "", notes: visit?.notes || "",
    }));
    const [icd, setIcd] = useState<Icd[]>(visit?.icd10 || []);
    const [icdQ, setIcdQ] = useState("");
    const [icdHits, setIcdHits] = useState<Icd[]>([]);
    const [followUp, setFollowUp] = useState(visit?.followUpDate ? isoDay(visit.followUpDate) : "");
    const [templateId, setTemplateId] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const firstRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        api.get("/clinic/doctors").then((r) => {
            setDoctors(r.data.items);
            if (!visit && !doctorId && r.data.items.length === 1) setDoctorId(r.data.items[0].id);
        }).catch(() => {});
        if (clinical) api.get("/clinic/templates", { params: { kind: "notes" } }).then((r) => setTemplates(r.data.items)).catch(() => {});
        firstRef.current?.focus();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!clinical || icdQ.trim().length < 2) { setIcdHits([]); return; }
        const h = setTimeout(() => {
            api.get("/clinic/icd10", { params: { q: icdQ } }).then((r) => setIcdHits(r.data.items)).catch(() => setIcdHits([]));
        }, 200);
        return () => clearTimeout(h);
    }, [icdQ, clinical]);

    const bmi = useMemo(() => bmiOf(vitals.weightKg, vitals.heightCm), [vitals.weightKg, vitals.heightCm]);

    // A template fills empty sections and adds to ones already written.
    const applyTemplate = (id: string) => {
        setTemplateId(id);
        const tpl = templates.find((x) => x.id === id);
        if (!tpl) return;
        setNotes((cur) => {
            const next = { ...cur };
            for (const f of NOTE_FIELDS) {
                const add = tpl.body?.[f];
                if (add) next[f] = cur[f].trim() ? `${cur[f].trim()}\n${add}` : add;
            }
            return next;
        });
    };

    const addIcd = (x: Icd) => {
        setIcd((cur) => (cur.some((c) => c.code === x.code) || cur.length >= 10 ? cur : [...cur, x]));
        setIcdQ(""); setIcdHits([]);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true); setError("");
        const body: any = { visitDate, doctorId: doctorId || null, vitals };
        if (clinical) Object.assign(body, notes, { icd10: icd, followUpDate: followUp || null, templateId: templateId || undefined });
        try {
            if (visit) await api.put(`/clinic/visits/${visit.id}`, body);
            else await api.post(`/clinic/patients/${patientId}/visits`, body);
            onDone();
        } catch (err) { setError(errMsg(err)); setSaving(false); }
    };

    const vitalInput = (key: string, label: string, unit?: string, step?: string, ref?: React.Ref<HTMLInputElement>) => (
        <label key={key} className="block">
            <span className="ui-label">{t(label)}{unit ? <span className="font-normal text-slate-400"> {unit}</span> : null}</span>
            <input ref={ref} className="ui-input" type="number" inputMode="decimal" step={step || "1"} value={vitals[key] || ""}
                onChange={(e) => setVitals((v) => ({ ...v, [key]: e.target.value }))} />
        </label>
    );

    return (
        <form onSubmit={submit} className="ui-card space-y-5 p-4 sm:p-5">
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                    <span className="ui-label">{t("visit.date")}</span>
                    <input type="date" className="ui-input" max={addDays(1)} value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
                </label>
                <label className="block">
                    <span className="ui-label">{t("visit.doctor")}</span>
                    <select className="ui-input" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                        <option value="">{t("visit.noDoctor")}</option>
                        {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialty ? ` · ${d.specialty}` : ""}</option>)}
                    </select>
                </label>
            </div>

            <fieldset>
                <legend className="mb-2 text-sm font-semibold text-slate-900">{t("visit.vitals")}</legend>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="col-span-2 grid grid-cols-2 gap-2">
                        {vitalInput("bpSystolic", "vitals.bpUpper", "mmHg", "1", firstRef)}
                        {vitalInput("bpDiastolic", "vitals.bpLower", "mmHg")}
                    </div>
                    {VITAL_FIELDS.map((v) => vitalInput(v.key, v.label, v.unit, v.step))}
                    <div className="flex flex-col justify-end">
                        <span className="ui-label">BMI</span>
                        <p className="flex min-h-[44px] items-center rounded-xl bg-slate-50 px-3 text-sm font-semibold text-slate-700">{bmi || "—"}</p>
                    </div>
                </div>
                <p className="ui-hint">{t("visit.tempHint")}</p>
            </fieldset>

            {clinical && (
                <>
                    {templates.length > 0 && (
                        <label className="block">
                            <span className="ui-label">{t("visit.template")}</span>
                            <select className="ui-input" value={templateId} onChange={(e) => applyTemplate(e.target.value)}>
                                <option value="">{t("visit.templateNone")}</option>
                                {templates.map((x) => <option key={x.id} value={x.id}>{x.name}{x.specialty ? ` · ${x.specialty}` : ""}</option>)}
                            </select>
                        </label>
                    )}
                    {NOTE_FIELDS.map((f) => (
                        <label key={f} className="block">
                            <span className="ui-label">{t(`visit.${f}`)}</span>
                            <textarea className="ui-input" rows={f === "chiefComplaint" || f === "diagnosisText" ? 2 : 3}
                                value={notes[f]} onChange={(e) => setNotes((n) => ({ ...n, [f]: e.target.value }))} />
                        </label>
                    ))}
                    <div>
                        <span className="ui-label">{t("visit.icd10")}</span>
                        {icd.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-1.5">
                                {icd.map((c) => (
                                    <span key={c.code} className="ui-badge border-blue-200 bg-blue-50 text-blue-800">
                                        {c.code} {c.title}
                                        <button type="button" onClick={() => setIcd((cur) => cur.filter((x) => x.code !== c.code))} aria-label={t("common.remove")}><X className="h-3 w-3" /></button>
                                    </span>
                                ))}
                            </div>
                        )}
                        <div className="relative">
                            <input className="ui-input" value={icdQ} onChange={(e) => setIcdQ(e.target.value)} placeholder={t("visit.icd10Hint")}
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (icdHits[0]) addIcd(icdHits[0]); } }} />
                            {icdHits.length > 0 && (
                                <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                                    {icdHits.map((h) => (
                                        <li key={h.code}>
                                            <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-blue-50" onClick={() => addIcd(h)}>
                                                <span className="font-semibold">{h.code}</span> {h.title}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                    <div>
                        <span className="ui-label">{t("visit.followUp")}</span>
                        <div className="flex flex-wrap items-center gap-2">
                            <input type="date" className="ui-input w-auto" min={isoDay()} value={followUp} onChange={(e) => setFollowUp(e.target.value)} aria-label={t("visit.followUp")} />
                            {[3, 7, 15, 30].map((n) => (
                                <button key={n} type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setFollowUp(addDays(n))}>{t("visit.inDays", { n })}</button>
                            ))}
                            {followUp && <button type="button" className="text-xs text-slate-500 hover:underline" onClick={() => setFollowUp("")}>{t("common.clear")}</button>}
                        </div>
                    </div>
                </>
            )}

            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            <div className="flex justify-end gap-2">
                <button type="button" className="ui-btn-secondary" onClick={onCancel}>{t("common.cancel")}</button>
                <button type="submit" className="ui-btn-primary" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("visit.save")}</button>
            </div>
        </form>
    );
}
