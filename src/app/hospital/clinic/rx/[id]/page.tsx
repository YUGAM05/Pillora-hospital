"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, CopyPlus, FileText, History, Loader2, Lock, Plus, Printer, Save, Send, Store, Trash2, X } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useClinic } from "../../ClinicContext";
import { DoctorOption, PatientFull, ageSex, errMsg, fmtDate, fmtDateTime } from "../../patients/shared";
import {
    DURATION_PRESETS, FREQUENCY_PRESETS, Rx, RxItem, STATUS_STYLE, SendRxDialog, TIMINGS,
    allergyHits, emptyItem, openRxPdf, rxLabel,
} from "../shared";

interface RxTemplate { id: string; name: string; body: { items?: RxItem[]; investigations?: string[]; notes?: string } }
type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

/** Prescription for one visit: write, finalise, then print or send. */
export default function RxPage() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const me = useClinic();
    const [rx, setRx] = useState<Rx | null>(null);
    const [patient, setPatient] = useState<PatientFull | null>(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        try {
            const r = await api.get(`/clinic/prescriptions/${id}`);
            setRx(r.data); setError("");
            const p = await api.get(`/clinic/patients/${r.data.patientId}`).catch(() => null);
            if (p) setPatient(p.data);
        } catch (e) { setError(errMsg(e)); }
    }, [id]);
    useEffect(() => { load(); }, [load]);

    if (!rx) {
        return (
            <section className="ui-card p-5">
                {error ? <p className="text-sm text-rose-600">{error}</p> : <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}
            </section>
        );
    }

    return (
        <div className="space-y-4">
            <section className="ui-card p-4">
                <div className="flex flex-wrap items-start gap-3">
                    <Link href={`/hospital/clinic/patients/${rx.patientId}`} className="ui-btn-soft ui-btn-sm" aria-label={t("rx.backToPatient")}><ArrowLeft className="h-4 w-4" /></Link>
                    <div className="min-w-0 flex-1">
                        <h1 className="truncate text-lg font-semibold text-slate-900">{patient?.name || t("rx.title")}</h1>
                        <p className="text-sm text-slate-500">
                            {patient && <>{ageSex(patient)} · <span className="font-medium text-slate-700">{patient.code}</span> · </>}
                            {rxLabel(rx)}
                        </p>
                    </div>
                    <span className={`ui-badge ${STATUS_STYLE[rx.status]}`}>{t(`rx.status.${rx.status}`)}</span>
                </div>
                {patient?.allergies && (
                    <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700">
                        <AlertTriangle className="h-3.5 w-3.5" /> {t("patient.allergyBadge")}: {patient.allergies}
                    </p>
                )}
            </section>

            {rx.status === "draft" && rx.canEdit ? (
                <Editor key={rx.id} rx={rx} patient={patient} isOwnerLike={me.role !== "doctor"}
                    onFinal={(r) => setRx(r)} onDiscarded={() => router.push(`/hospital/clinic/patients/${rx.patientId}`)} />
            ) : (
                <FinalView rx={rx} onChanged={load} onRevised={(nid) => router.push(`/hospital/clinic/rx/${nid}`)} />
            )}
        </div>
    );
}

/* ----------------------------- Editor ----------------------------- */

function Editor({ rx, patient, isOwnerLike, onFinal, onDiscarded }: {
    rx: Rx; patient: PatientFull | null; isOwnerLike: boolean; onFinal: (r: Rx) => void; onDiscarded: () => void;
}) {
    const [items, setItems] = useState<RxItem[]>(rx.items?.length ? rx.items : [emptyItem()]);
    const [tests, setTests] = useState<string[]>(rx.investigations || []);
    const [notes, setNotes] = useState(rx.notes || "");
    const [doctorId, setDoctorId] = useState(rx.doctorId || "");
    const [doctors, setDoctors] = useState<DoctorOption[]>([]);
    const [templates, setTemplates] = useState<RxTemplate[]>([]);
    const [save, setSave] = useState<SaveState>("idle");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState("");
    const [templateId, setTemplateId] = useState<string | null>(null);
    // What the server last holds; autosave only when the screen differs from it.
    const lastSaved = useRef("");
    const nameRefs = useRef<(HTMLInputElement | null)[]>([]);

    useEffect(() => {
        api.get("/clinic/templates", { params: { kind: "rx" } }).then((r) => setTemplates(r.data.items || [])).catch(() => {});
        if (isOwnerLike) api.get("/clinic/doctors").then((r) => setDoctors(r.data.items || [])).catch(() => {});
    }, [isOwnerLike]);

    const body = useMemo(() => ({ items: items.filter((i) => i.medicineName.trim() || i.dose || i.frequency || i.duration || i.notes), investigations: tests, notes }), [items, tests, notes]);

    const persist = useCallback(async (): Promise<boolean> => {
        setSave("saving"); setError("");
        const snapshot = JSON.stringify([body, doctorId]);
        try {
            await api.put(`/clinic/prescriptions/${rx.id}`, { ...body, ...(isOwnerLike && doctorId ? { doctorId } : {}), ...(templateId ? { templateId } : {}) });
            lastSaved.current = snapshot;
            setTemplateId(null);
            setSave("saved");
            return true;
        } catch (e) { setError(errMsg(e)); setSave("error"); return false; }
    }, [rx.id, body, doctorId, isOwnerLike, templateId]);

    // Save a moment after typing stops.
    useEffect(() => {
        const snapshot = JSON.stringify([body, doctorId]);
        if (!lastSaved.current) { lastSaved.current = snapshot; return; } // as loaded
        if (snapshot === lastSaved.current) return;
        setSave("dirty");
        const h = setTimeout(() => { persist(); }, 1200);
        return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [body, doctorId]);

    const setItem = (i: number, patch: Partial<RxItem>) => setItems((list) => list.map((x, k) => (k === i ? { ...x, ...patch } : x)));
    // Move the cursor to the new line once it is on screen.
    const [focusRow, setFocusRow] = useState<number | null>(null);
    useEffect(() => { if (focusRow != null) { nameRefs.current[focusRow]?.focus(); setFocusRow(null); } }, [focusRow, items.length]);
    const addRow = () => { setFocusRow(items.length); setItems((l) => [...l, emptyItem()]); };
    const removeRow = (i: number) => setItems((l) => (l.length === 1 ? [emptyItem()] : l.filter((_, k) => k !== i)));

    const applyBody = (b: RxTemplate["body"], mode: "template" | "repeat") => {
        const filled = items.filter((i) => i.medicineName.trim());
        const incoming = (b.items || []).map((i) => ({ ...emptyItem(), ...i }));
        setItems([...filled, ...incoming].length ? [...filled, ...incoming] : [emptyItem()]);
        setTests((cur) => Array.from(new Set([...cur, ...(b.investigations || [])])));
        if (b.notes) setNotes((cur) => (cur ? `${cur}\n${b.notes}` : b.notes || ""));
        if (mode === "repeat") setError("");
    };

    const applyTemplate = (tid: string) => {
        const tpl = templates.find((x) => x.id === tid);
        if (!tpl) return;
        applyBody(tpl.body, "template");
        setTemplateId(tpl.id);
    };

    const repeatLast = async () => {
        setBusy("repeat"); setError("");
        try {
            const r = await api.get(`/clinic/patients/${rx.patientId}/prescriptions`);
            const last = (r.data.items as Rx[]).find((x) => x.status === "final" && x.id !== rx.id);
            if (!last) { setError(t("rx.noPrevious")); return; }
            applyBody({ items: last.items, investigations: last.investigations, notes: last.notes }, "repeat");
        } catch (e) { setError(errMsg(e)); } finally { setBusy(""); }
    };

    const saveAsTemplate = async () => {
        const name = window.prompt(t("rx.templateName"));
        if (!name?.trim()) return;
        setBusy("template"); setError("");
        try {
            const r = await api.post("/clinic/templates", { kind: "rx", name: name.trim(), body });
            setTemplates((l) => [...l, r.data]);
        } catch (e) { setError(errMsg(e)); } finally { setBusy(""); }
    };

    const preview = async () => { if (await persist()) openRxPdf(rx.id, setError); };

    const finalize = async () => {
        if (warnings.length && !window.confirm(t("rx.finalizeAllergyConfirm", { names: warnings.join(", ") }))) return;
        if (!warnings.length && !window.confirm(t("rx.finalizeConfirm"))) return;
        setBusy("final");
        try {
            if (!(await persist())) return;
            const r = await api.post(`/clinic/prescriptions/${rx.id}/finalize`);
            onFinal({ ...r.data, canRevise: true });
        } catch (e) { setError(errMsg(e)); } finally { setBusy(""); }
    };

    const discard = async () => {
        if (!window.confirm(t("rx.discardConfirm"))) return;
        try { await api.delete(`/clinic/prescriptions/${rx.id}`); onDiscarded(); } catch (e) { setError(errMsg(e)); }
    };

    const warnings = allergyHits(items.map((i) => i.medicineName), patient?.allergies || "");

    return (
        <section className="ui-card space-y-5 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
                {isOwnerLike && (
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                        {t("rx.signingDoctor")}
                        <select className="ui-input w-auto py-1.5" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                            <option value="">{t("rx.chooseDoctor")}</option>
                            {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name}</option>)}
                        </select>
                    </label>
                )}
                {!isOwnerLike && rx.doctorName && <span className="text-sm text-slate-600">Dr. {rx.doctorName}</span>}
                <span className="ml-auto flex flex-wrap items-center gap-1.5">
                    {templates.length > 0 && (
                        <select className="ui-input w-auto py-1.5 text-sm" value="" onChange={(e) => applyTemplate(e.target.value)} aria-label={t("rx.useTemplate")}>
                            <option value="">{t("rx.useTemplate")}</option>
                            {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </select>
                    )}
                    <button type="button" className="ui-btn-soft ui-btn-sm" disabled={!!busy} onClick={repeatLast}>
                        {busy === "repeat" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <History className="h-3.5 w-3.5" />} {t("rx.repeatLast")}
                    </button>
                </span>
            </div>

            {warnings.length > 0 && (
                <p className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t("rx.allergyWarning", { names: warnings.join(", "), allergies: patient?.allergies || "" })}
                </p>
            )}

            <div>
                <h2 className="mb-2 text-sm font-semibold text-slate-900">{t("rx.medicines")}</h2>
                <div className="space-y-3">
                    {items.map((it, i) => (
                        <MedicineRow key={i} index={i} item={it} onChange={(p) => setItem(i, p)} onRemove={() => removeRow(i)}
                            onEnterLast={i === items.length - 1 ? addRow : undefined}
                            nameRef={(el) => { nameRefs.current[i] = el; }}
                            warn={warnings.includes(it.medicineName)} />
                    ))}
                </div>
                <button type="button" className="ui-btn-soft ui-btn-sm mt-2" onClick={addRow}><Plus className="h-3.5 w-3.5" /> {t("rx.addMedicine")}</button>
            </div>

            <TestsInput tests={tests} onChange={setTests} />

            <div>
                <label htmlFor="rx-notes" className="mb-1 block text-sm font-semibold text-slate-900">{t("rx.advice")}</label>
                <textarea id="rx-notes" rows={3} maxLength={2000} className="ui-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("rx.advicePlaceholder")} />
            </div>

            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <button type="button" className="ui-btn-primary" disabled={!!busy} onClick={finalize}>
                    {busy === "final" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />} {t("rx.finalize")}
                </button>
                <button type="button" className="ui-btn-secondary" disabled={!!busy} onClick={preview}><FileText className="h-4 w-4" /> {t("rx.preview")}</button>
                <button type="button" className="ui-btn-soft" disabled={!!busy} onClick={saveAsTemplate}>
                    {busy === "template" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CopyPlus className="h-4 w-4" />} {t("rx.saveTemplate")}
                </button>
                <span className="text-xs text-slate-500" aria-live="polite">
                    {save === "saving" ? t("rx.saving") : save === "saved" ? <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5" />{t("rx.saved")}</span>
                        : save === "dirty" ? t("rx.unsaved") : save === "error" ? <button type="button" className="inline-flex items-center gap-1 text-rose-600 underline" onClick={() => persist()}><Save className="h-3.5 w-3.5" />{t("rx.retrySave")}</button> : null}
                </span>
                <button type="button" className="ui-btn-soft ml-auto text-rose-600" onClick={discard}><Trash2 className="h-4 w-4" /> {t("rx.discard")}</button>
            </div>
        </section>
    );
}

function MedicineRow({ index, item, onChange, onRemove, onEnterLast, nameRef, warn }: {
    index: number; item: RxItem; onChange: (p: Partial<RxItem>) => void; onRemove: () => void;
    onEnterLast?: () => void; nameRef: (el: HTMLInputElement | null) => void; warn: boolean;
}) {
    const [suggest, setSuggest] = useState<string[]>([]);
    const [open, setOpen] = useState(false);
    const [hi, setHi] = useState(0);
    const seq = useRef(0);

    useEffect(() => {
        const q = item.medicineName.trim();
        if (!open || q.length < 2) { setSuggest([]); return; }
        const my = ++seq.current;
        const h = setTimeout(async () => {
            try {
                const r = await api.get("/clinic/medicines", { params: { q } });
                if (my === seq.current) { setSuggest((r.data.items || []).map((x: any) => x.name).filter((n: string) => n.toLowerCase() !== q.toLowerCase())); setHi(0); }
            } catch { /* autocomplete is a nicety */ }
        }, 180);
        return () => clearTimeout(h);
    }, [item.medicineName, open]);

    const pick = (name: string) => { onChange({ medicineName: name }); setOpen(false); setSuggest([]); };
    const enterAdds = (e: React.KeyboardEvent) => { if (e.key === "Enter" && onEnterLast) { e.preventDefault(); onEnterLast(); } };

    return (
        <div className={`rounded-xl border p-3 ${warn ? "border-rose-300 bg-rose-50/40" : "border-slate-200"}`}>
            <div className="flex items-start gap-2">
                <span className="mt-2 w-5 shrink-0 text-right text-xs font-medium text-slate-400">{index + 1}</span>
                <div className="grid flex-1 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                    <div className="relative">
                        <input ref={nameRef} className="ui-input" placeholder={t("rx.medicineName")} maxLength={120} value={item.medicineName} autoComplete="off"
                            aria-label={t("rx.medicineName")}
                            onChange={(e) => { onChange({ medicineName: e.target.value }); setOpen(true); }}
                            onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
                            onKeyDown={(e) => {
                                if (open && suggest.length) {
                                    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, suggest.length - 1)); return; }
                                    if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); return; }
                                    if (e.key === "Enter" || e.key === "Tab") { if (e.key === "Enter") e.preventDefault(); pick(suggest[hi]); return; }
                                    if (e.key === "Escape") { setOpen(false); return; }
                                }
                            }} />
                        {open && suggest.length > 0 && (
                            <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg" role="listbox">
                                {suggest.map((s, k) => (
                                    <li key={s} role="option" aria-selected={k === hi}>
                                        <button type="button" className={`w-full px-3 py-1.5 text-left text-sm ${k === hi ? "bg-blue-50" : "hover:bg-slate-50"}`} onMouseDown={(e) => { e.preventDefault(); pick(s); }}>{s}</button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    <input className="ui-input" placeholder={t("rx.dose")} aria-label={t("rx.dose")} maxLength={40} value={item.dose} onChange={(e) => onChange({ dose: e.target.value })} />
                    <input className="ui-input" placeholder={t("rx.frequency")} aria-label={t("rx.frequency")} maxLength={40} value={item.frequency} onChange={(e) => onChange({ frequency: e.target.value })} />
                    <input className="ui-input" placeholder={t("rx.duration")} aria-label={t("rx.duration")} maxLength={40} value={item.duration} onChange={(e) => onChange({ duration: e.target.value })} onKeyDown={enterAdds} />
                </div>
                <button type="button" className="ui-btn-soft ui-btn-sm mt-1 text-slate-400" onClick={onRemove} aria-label={t("common.remove")}><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-7">
                {FREQUENCY_PRESETS.map((f) => (
                    <button key={f} type="button" onClick={() => onChange({ frequency: f })}
                        className={`rounded-full px-2.5 py-0.5 text-xs ring-1 ${item.frequency === f ? "bg-blue-600 text-white ring-blue-600" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>{f}</button>
                ))}
                <span className="mx-1 h-4 w-px bg-slate-200" />
                {DURATION_PRESETS.map((d) => (
                    <button key={d} type="button" onClick={() => onChange({ duration: d })}
                        className={`rounded-full px-2.5 py-0.5 text-xs ring-1 ${item.duration === d ? "bg-slate-800 text-white ring-slate-800" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>{d}</button>
                ))}
            </div>
            <div className="mt-2 grid gap-2 pl-7 sm:grid-cols-[12rem_1fr]">
                <select className="ui-input py-1.5 text-sm" value={item.timing} onChange={(e) => onChange({ timing: e.target.value as RxItem["timing"] })} aria-label={t("rx.timing")}>
                    {TIMINGS.map((x) => <option key={x} value={x}>{t(`rx.timing.${x}`)}</option>)}
                </select>
                <input className="ui-input py-1.5 text-sm" placeholder={t("rx.itemNotes")} aria-label={t("rx.itemNotes")} maxLength={200} value={item.notes} onChange={(e) => onChange({ notes: e.target.value })} onKeyDown={enterAdds} />
            </div>
        </div>
    );
}

function TestsInput({ tests, onChange }: { tests: string[]; onChange: (t: string[]) => void }) {
    const [text, setText] = useState("");
    const add = () => {
        const v = text.trim().slice(0, 120);
        if (v && !tests.includes(v) && tests.length < 20) onChange([...tests, v]);
        setText("");
    };
    return (
        <div>
            <label htmlFor="rx-tests" className="mb-1 block text-sm font-semibold text-slate-900">{t("rx.tests")}</label>
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 p-2">
                {tests.map((x) => (
                    <span key={x} className="ui-badge border-slate-200 bg-slate-50 text-slate-700">
                        {x}<button type="button" onClick={() => onChange(tests.filter((y) => y !== x))} aria-label={t("common.remove")}><X className="h-3 w-3" /></button>
                    </span>
                ))}
                <input id="rx-tests" className="min-w-[10rem] flex-1 border-0 bg-transparent px-1 py-1 text-sm outline-none" placeholder={t("rx.testsPlaceholder")} value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } else if (e.key === "Backspace" && !text && tests.length) onChange(tests.slice(0, -1)); }}
                    onBlur={add} />
            </div>
        </div>
    );
}

/* --------------------------- Final view --------------------------- */

function FinalView({ rx, onChanged, onRevised }: { rx: Rx; onChanged: () => void; onRevised: (id: string) => void }) {
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const revise = async () => {
        setBusy(true); setError("");
        try { const r = await api.post(`/clinic/prescriptions/${rx.id}/revise`); onRevised(r.data.id); }
        catch (e: any) {
            const d = e?.response?.data;
            if (d?.code === "DRAFT_OPEN" && d.draftId && window.confirm(t("rx.draftOpenGo"))) { onRevised(d.draftId); return; }
            setError(errMsg(e));
        } finally { setBusy(false); }
    };

    return (
        <section className="ui-card space-y-4 p-4 sm:p-5">
            {rx.status === "superseded" && (
                <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
                    {t("rx.supersededNote")} {rx.supersededById && <Link className="font-medium text-blue-600 underline" href={`/hospital/clinic/rx/${rx.supersededById}`}>{t("rx.openNewer")}</Link>}
                </p>
            )}
            <p className="text-sm text-slate-600">
                {rx.doctorName && <>Dr. {rx.doctorName} · </>}{t("rx.finalisedOn", { date: fmtDateTime(rx.finalizedAt) })}
                {rx.sendCount > 0 && <> · {t("rx.sentTimes", { n: rx.sendCount, date: fmtDate(rx.lastSentAt) })}</>}
            </p>
            {(rx.allergyWarnings || []).length > 0 && (
                <p className="flex items-center gap-1.5 text-sm text-rose-700"><AlertTriangle className="h-4 w-4" /> {t("rx.finalAllergy", { names: rx.allergyWarnings!.join(", ") })}</p>
            )}
            {(rx.items || []).length > 0 && (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead><tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                            <th className="py-2 pr-2">#</th><th className="py-2 pr-2">{t("rx.medicineName")}</th><th className="py-2 pr-2">{t("rx.dose")}</th>
                            <th className="py-2 pr-2">{t("rx.frequency")}</th><th className="py-2 pr-2">{t("rx.duration")}</th><th className="py-2">{t("rx.timing")}</th>
                        </tr></thead>
                        <tbody>
                            {rx.items!.map((i, k) => (
                                <tr key={k} className="border-b border-slate-100 align-top">
                                    <td className="py-2 pr-2 text-slate-400">{k + 1}</td>
                                    <td className="py-2 pr-2 font-medium text-slate-900">{i.medicineName}{i.notes && <span className="block text-xs font-normal italic text-slate-500">{i.notes}</span>}</td>
                                    <td className="py-2 pr-2">{i.dose}</td><td className="py-2 pr-2">{i.frequency}</td><td className="py-2 pr-2">{i.duration}</td>
                                    <td className="py-2">{t(`rx.timing.${i.timing}`)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {(rx.investigations || []).length > 0 && (
                <div><h3 className="text-sm font-semibold text-slate-900">{t("rx.tests")}</h3><p className="text-sm text-slate-700">{rx.investigations!.join(", ")}</p></div>
            )}
            {rx.notes && <div><h3 className="text-sm font-semibold text-slate-900">{t("rx.advice")}</h3><p className="whitespace-pre-wrap text-sm text-slate-700">{rx.notes}</p></div>}

            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <button type="button" className="ui-btn-primary" onClick={() => openRxPdf(rx.id, setError)}><Printer className="h-4 w-4" /> {t("rx.print")}</button>
                {rx.status === "final" && <button type="button" className="ui-btn-secondary" onClick={() => setSending(true)}><Send className="h-4 w-4" /> {t("rx.sendToPatient")}</button>}
                {rx.status === "final" && rx.canRevise && (
                    <button type="button" className="ui-btn-soft" disabled={busy} onClick={revise}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CopyPlus className="h-4 w-4" />} {t("rx.newVersion")}</button>
                )}
                {/* Reserved for the pharmacy marketplace (not in this phase). */}
                <button type="button" className="ui-btn-soft ml-auto cursor-not-allowed opacity-50" disabled title={t("rx.pharmacySoon")}><Store className="h-4 w-4" /> {t("rx.sendPharmacy")}</button>
            </div>
            {sending && <SendRxDialog rx={rx} onClose={() => setSending(false)} onSent={onChanged} />}
        </section>
    );
}
