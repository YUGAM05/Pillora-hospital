"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan, useClinic } from "../../ClinicContext";
import { PatientFull, Visit, errMsg, fmtDate, vitalsLine } from "../shared";
import VisitForm from "./VisitForm";
import VisitRx from "./VisitRx";
import { Rx } from "../../rx/shared";

export default function VisitsTab({ patient, onChanged }: { patient: PatientFull; onChanged: () => void }) {
    const me = useClinic();
    const can = useCan();
    const [items, setItems] = useState<Visit[]>([]);
    const [page, setPage] = useState(1);
    const [more, setMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState<Visit | "new" | null>(null);

    const load = useCallback(async (p: number) => {
        setLoading(true); setError("");
        try {
            const r = await api.get(`/clinic/patients/${patient.id}/visits`, { params: { page: p } });
            setItems((prev) => (p === 1 ? r.data.items : [...prev, ...r.data.items]));
            setMore(r.data.more); setPage(p);
        } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
    }, [patient.id]);

    useEffect(() => { load(1); }, [load]);

    // Prescriptions of all visits in one call (contents only for clinical roles).
    const rxAllowed = can("prescriptionRead", "prescriptionDeliver");
    const [rxList, setRxList] = useState<Rx[]>([]);
    const [rxClinical, setRxClinical] = useState(false);
    const loadRx = useCallback(async () => {
        if (!rxAllowed) return;
        try {
            const r = await api.get(`/clinic/patients/${patient.id}/prescriptions`);
            setRxList(r.data.items || []); setRxClinical(!!r.data.clinical);
        } catch { /* the visits still show */ }
    }, [patient.id, rxAllowed]);
    useEffect(() => { loadRx(); }, [loadRx]);
    // Same rule as the server: doctors write for their own visits; the owner for any.
    const mayWriteRx = (v: Visit) => can("prescriptionWrite") && (me.role !== "doctor" || (!!me.doctorId && (!v.doctorId || v.doctorId === me.doctorId)));

    const canWrite = can("clinicalWrite", "vitalsWrite");
    // Doctors change only their own visits (the server enforces this too).
    const mayEdit = (v: Visit) => canWrite && (me.role !== "doctor" || (!!me.doctorId && v.doctorId === me.doctorId));

    const done = () => { setEditing(null); load(1); onChanged(); };

    const remove = async (v: Visit) => {
        if (!window.confirm(t("visit.removeConfirm", { date: fmtDate(v.visitDate) }))) return;
        try { await api.delete(`/clinic/visits/${v.id}`); done(); } catch (e) { setError(errMsg(e)); }
    };

    return (
        <div className="space-y-3">
            {canWrite && editing === null && (
                <button className="ui-btn-primary" onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> {t("visit.new")}</button>
            )}
            {editing === "new" && <VisitForm patientId={patient.id} onDone={done} onCancel={() => setEditing(null)} />}
            {error && <p className="text-sm text-rose-600">{error}</p>}

            {!loading && items.length === 0 && editing === null && <div className="ui-empty">{t("visit.none")}</div>}

            {items.map((v) => editing !== "new" && editing?.id === v.id ? (
                <VisitForm key={v.id} patientId={patient.id} visit={v} onDone={done} onCancel={() => setEditing(null)} />
            ) : (
                <article key={v.id} className="ui-card p-4">
                    <header className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{fmtDate(v.visitDate)}</h3>
                        {v.doctorName && <span className="text-sm text-slate-500">· {v.doctorName}</span>}
                        {v.followUpDate && (
                            <span className="ui-badge border-indigo-200 bg-indigo-50 text-indigo-700"><CalendarClock className="h-3 w-3" /> {t("visit.followUpOn", { date: fmtDate(v.followUpDate) })}</span>
                        )}
                        {mayEdit(v) && editing === null && (
                            <span className="ml-auto flex gap-1">
                                <button className="ui-btn-soft ui-btn-sm" onClick={() => setEditing(v)} aria-label={t("common.edit")}><Pencil className="h-3.5 w-3.5" /> {t("common.edit")}</button>
                                {can("clinicalWrite") && <button className="ui-btn-soft ui-btn-sm text-rose-600" onClick={() => remove(v)} aria-label={t("common.remove")}><Trash2 className="h-3.5 w-3.5" /></button>}
                            </span>
                        )}
                    </header>
                    {v.vitals && <p className="mt-1 text-sm text-slate-600">{vitalsLine(v.vitals)}</p>}
                    {v.chiefComplaint !== undefined && (
                        <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[140px_1fr]">
                            {(["chiefComplaint", "examination", "diagnosisText", "advice", "notes"] as const).map((f) => v[f] ? (
                                <div key={f} className="contents">
                                    <dt className="text-slate-500">{t(`visit.${f}`)}</dt>
                                    <dd className="whitespace-pre-wrap text-slate-800">{v[f]}</dd>
                                </div>
                            ) : null)}
                            {v.icd10 && v.icd10.length > 0 && (
                                <div className="contents">
                                    <dt className="text-slate-500">ICD-10</dt>
                                    <dd className="flex flex-wrap gap-1">{v.icd10.map((c) => <span key={c.code} className="ui-badge border-slate-200 bg-slate-50 text-slate-700">{c.code} {c.title}</span>)}</dd>
                                </div>
                            )}
                        </dl>
                    )}
                    {rxAllowed && (
                        <VisitRx visitId={v.id} list={rxList.filter((r) => r.visitId === v.id)} clinical={rxClinical} mayWrite={mayWriteRx(v)} onChanged={loadRx} />
                    )}
                </article>
            ))}

            {loading && <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}
            {more && !loading && <button className="ui-btn-secondary" onClick={() => load(page + 1)}>{t("audit.more")}</button>}
        </div>
    );
}
