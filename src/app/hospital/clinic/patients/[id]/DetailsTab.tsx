"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { PatientFull, errMsg, fmtDateTime } from "../shared";
import { BasicFields, MoreFields, PatientForm, bodyFromForm, formFromPatient } from "../PatientFields";

export default function DetailsTab({ patient, onSaved }: { patient: PatientFull; onSaved: (p: PatientFull) => void }) {
    const [f, setF] = useState<PatientForm>(() => formFromPatient(patient));
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState("");
    const set = (patch: Partial<PatientForm>) => { setSaved(false); setF((x) => ({ ...x, ...patch })); };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true); setError("");
        try {
            const r = await api.put(`/clinic/patients/${patient.id}`, bodyFromForm(f));
            onSaved(r.data); setSaved(true);
        } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
    };

    return (
        <form onSubmit={save} className="ui-card space-y-5 p-5">
            <BasicFields f={f} set={set} />
            <MoreFields f={f} set={set} />
            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
                <button type="submit" className="ui-btn-primary" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("common.save")}</button>
                {saved && <span className="flex items-center gap-1 text-sm text-emerald-700"><Check className="h-4 w-4" /> {t("setup.saved")}</span>}
                <span className="ml-auto text-xs text-slate-400">{t("patient.registered")} {fmtDateTime(patient.createdAt)}</span>
            </div>
        </form>
    );
}
