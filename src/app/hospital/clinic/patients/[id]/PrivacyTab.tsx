"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { PatientFull, errMsg, fmtDateTime } from "../shared";

interface ConsentRow { id: string; purpose: "treatment" | "messages"; channel: string; givenAt: string; withdrawnAt: string | null }

/**
 * DPDP: what the patient agreed to, withdrawing / giving consent, and logging
 * a request for a copy or deletion of their data (the owner carries it out).
 */
export default function PrivacyTab({ patient, onChanged }: { patient: PatientFull; onChanged: () => void }) {
    const [rows, setRows] = useState<ConsentRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [note, setNote] = useState("");

    const load = useCallback(async () => {
        try {
            const r = await api.get(`/clinic/patients/${patient.id}/consents`);
            setRows(r.data.items);
        } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
    }, [patient.id]);

    useEffect(() => { load(); }, [load]);

    const active = (purpose: string) => rows.some((r) => r.purpose === purpose && !r.withdrawnAt);

    const toggle = async (purpose: "treatment" | "messages") => {
        const given = !active(purpose);
        if (!given && purpose === "treatment" && !window.confirm(t("privacy.withdrawCareConfirm"))) return;
        setBusy(purpose); setError(""); setNotice("");
        try {
            await api.post(`/clinic/patients/${patient.id}/consents`, { purpose, given });
            await load(); onChanged();
        } catch (e) { setError(errMsg(e)); } finally { setBusy(""); }
    };

    const request = async (kind: "export" | "delete") => {
        if (kind === "delete" && !window.confirm(t("privacy.deleteRequestConfirm"))) return;
        setBusy(kind); setError(""); setNotice("");
        try {
            await api.post(`/clinic/patients/${patient.id}/data-requests`, { kind, note, requestedVia: "desk" });
            setNote(""); setNotice(t(kind === "export" ? "privacy.exportLogged" : "privacy.deleteLogged"));
        } catch (e) { setError(errMsg(e)); } finally { setBusy(""); }
    };

    if (loading) return <Loader2 className="h-5 w-5 animate-spin text-slate-400" />;

    return (
        <div className="space-y-4">
            <section className="ui-card space-y-3 p-5">
                <h2 className="text-sm font-semibold text-slate-900">{t("privacy.consents")}</h2>
                {(["treatment", "messages"] as const).map((p) => (
                    <div key={p} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
                        <div>
                            <p className="text-sm font-medium text-slate-800">{t(`privacy.${p}`)}</p>
                            <p className="text-xs text-slate-500">{active(p) ? t("privacy.given") : t("privacy.notGiven")}</p>
                        </div>
                        <button className={active(p) ? "ui-btn-secondary ui-btn-sm" : "ui-btn-primary ui-btn-sm"} disabled={!!busy} onClick={() => toggle(p)}>
                            {busy === p && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {active(p) ? t("privacy.withdraw") : t("privacy.record")}
                        </button>
                    </div>
                ))}
                {rows.length > 0 && (
                    <details className="text-sm">
                        <summary className="cursor-pointer text-slate-500">{t("privacy.history")}</summary>
                        <ul className="mt-2 space-y-1 text-xs text-slate-600">
                            {rows.map((r) => (
                                <li key={r.id}>{t(`privacy.${r.purpose}`)}: {t("privacy.givenOn", { at: fmtDateTime(r.givenAt) })}{r.withdrawnAt ? ` · ${t("privacy.withdrawnOn", { at: fmtDateTime(r.withdrawnAt) })}` : ""}</li>
                            ))}
                        </ul>
                    </details>
                )}
            </section>

            <section className="ui-card space-y-3 p-5">
                <h2 className="text-sm font-semibold text-slate-900">{t("privacy.requests")}</h2>
                <p className="text-sm text-slate-500">{t("privacy.requestsHint")}</p>
                <input className="ui-input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("privacy.notePlaceholder")} aria-label={t("privacy.notePlaceholder")} />
                <div className="flex flex-wrap gap-2">
                    <button className="ui-btn-secondary" disabled={!!busy} onClick={() => request("export")}>{busy === "export" && <Loader2 className="h-4 w-4 animate-spin" />} {t("privacy.askExport")}</button>
                    <button className="ui-btn-secondary text-rose-700" disabled={!!busy} onClick={() => request("delete")}>{busy === "delete" && <Loader2 className="h-4 w-4 animate-spin" />} {t("privacy.askDelete")}</button>
                </div>
                {notice && <p className="text-sm text-emerald-700">{notice}</p>}
            </section>
            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
        </div>
    );
}
