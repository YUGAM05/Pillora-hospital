"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2, UserRound } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useClinic } from "../ClinicContext";
import { Dialog, PatientSummary, ageSex, errMsg, fmtDate } from "./shared";
import { BasicFields, MoreFields, PatientForm, bodyFromForm, emptyPatientForm } from "./PatientFields";

/**
 * Register a patient in one screen: name, sex, age, mobile, consent, Enter.
 * If the mobile is already on file, the matches show at once so the desk can
 * open the existing record or mark this as a family member on the same number.
 */
export default function RegisterDialog({ prefill, onClose, onCreated }: {
    prefill?: Partial<PatientForm>; onClose: () => void;
    /** Walk-in / booking flows: hand the new record back instead of opening it. */
    onCreated?: (p: PatientSummary) => void;
}) {
    const me = useClinic();
    const router = useRouter();
    const [f, setF] = useState<PatientForm>({ ...emptyPatientForm(me.settings.defaultLanguage as PatientForm["preferredLanguage"]), ...prefill });
    const [more, setMore] = useState(false);
    const [consentCare, setConsentCare] = useState(false);
    const [consentMsg, setConsentMsg] = useState(false);
    const [matches, setMatches] = useState<PatientSummary[]>([]);
    const [familyMember, setFamilyMember] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const set = (patch: Partial<PatientForm>) => {
        setF((x) => ({ ...x, ...patch }));
        if ("mobile" in patch) { setMatches([]); setFamilyMember(false); }
    };

    const checkMobile = async () => {
        const digits = f.mobile.replace(/\D/g, "").slice(-10);
        if (digits.length !== 10) return;
        try {
            const r = await api.get("/clinic/patients/check-mobile", { params: { mobile: digits } });
            setMatches(r.data.matches || []);
        } catch { /* the server checks again on save */ }
    };

    // Mobile typed in the search box: check it straight away.
    useEffect(() => { if (prefill?.mobile) checkMobile(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        if (!consentCare) { setError(t("register.consentNeeded")); return; }
        setSaving(true);
        try {
            const r = await api.post("/clinic/patients", {
                ...bodyFromForm(f),
                consent: { treatment: true, messages: consentMsg },
                confirmDuplicate: familyMember,
            });
            if (onCreated) onCreated(r.data);
            else router.push(`/hospital/clinic/patients/${r.data.id}`);
        } catch (err: any) {
            if (err?.response?.data?.code === "POSSIBLE_DUPLICATE") {
                setMatches(err.response.data.matches || []);
                setError(t("register.duplicateFound"));
            } else setError(errMsg(err));
            setSaving(false);
        }
    };

    return (
        <Dialog title={t("register.title")} onClose={onClose} wide={more}>
            <form onSubmit={submit} className="space-y-4">
                <BasicFields f={f} set={set} autoFocus onMobileBlur={checkMobile} />

                {matches.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                        <p className="text-sm font-medium text-amber-900">{t("register.sameMobile", { n: matches.length })}</p>
                        <ul className="mt-2 space-y-1.5">
                            {matches.map((m) => (
                                <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm">
                                    <span className="min-w-0 truncate"><UserRound className="mr-1 inline h-4 w-4 text-slate-400" />{m.name} <span className="text-slate-500">· {ageSex(m)} · {m.code}</span>
                                        {m.lastVisitAt && <span className="ml-1 text-xs text-slate-400">{t("patient.lastVisit")} {fmtDate(m.lastVisitAt)}</span>}</span>
                                    <button type="button" className="ui-btn-secondary ui-btn-sm" onClick={() => (onCreated ? onCreated(m) : router.push(`/hospital/clinic/patients/${m.id}`))}>{t(onCreated ? "register.useThis" : "register.openThis")}</button>
                                </li>
                            ))}
                        </ul>
                        <label className="mt-3 flex items-center gap-2 text-sm text-amber-900">
                            <input type="checkbox" className="h-4 w-4" checked={familyMember} onChange={(e) => setFamilyMember(e.target.checked)} />
                            {t("register.familyMember")}
                        </label>
                    </div>
                )}

                <button type="button" className="flex items-center gap-1 text-sm font-medium text-blue-600" onClick={() => setMore((x) => !x)} aria-expanded={more}>
                    <ChevronDown className={`h-4 w-4 transition ${more ? "rotate-180" : ""}`} /> {more ? t("register.fewerDetails") : t("register.moreDetails")}
                </button>
                {more && <MoreFields f={f} set={set} />}

                <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                    <label className="flex items-start gap-2 text-sm text-slate-800">
                        <input type="checkbox" className="mt-0.5 h-4 w-4" checked={consentCare} onChange={(e) => setConsentCare(e.target.checked)} />
                        <span>{t("register.consentCare")} *</span>
                    </label>
                    <label className="flex items-start gap-2 text-sm text-slate-800">
                        <input type="checkbox" className="mt-0.5 h-4 w-4" checked={consentMsg} onChange={(e) => setConsentMsg(e.target.checked)} />
                        <span>{t("register.consentMessages")}</span>
                    </label>
                </div>

                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" className="ui-btn-secondary" onClick={onClose}>{t("common.cancel")}</button>
                    <button type="submit" className="ui-btn-primary" disabled={saving || (matches.length > 0 && !familyMember)}>
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("register.save")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
