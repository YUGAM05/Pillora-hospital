"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Loader2, Phone } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan } from "../../ClinicContext";
import { PatientFull, ageSex, errMsg, fmtDate } from "../shared";
import VisitsTab from "./VisitsTab";
import ReportsTab from "./ReportsTab";
import DetailsTab from "./DetailsTab";
import PrivacyTab from "./PrivacyTab";
import BillsTab from "./BillsTab";

type Tab = "visits" | "reports" | "bills" | "details" | "privacy";

export default function PatientPage() {
    const { id } = useParams<{ id: string }>();
    const can = useCan();
    const [p, setP] = useState<PatientFull | null>(null);
    const [error, setError] = useState("");
    const [tab, setTab] = useState<Tab>("visits");

    const load = useCallback(async () => {
        try {
            const r = await api.get(`/clinic/patients/${id}`);
            setP(r.data); setError("");
        } catch (e) { setError(errMsg(e)); }
    }, [id]);

    useEffect(() => { load(); }, [load]);

    if (!p) {
        return (
            <section className="ui-card p-5">
                {error ? (
                    <div className="space-y-3"><p className="text-sm text-rose-600">{error}</p><Link href="/hospital/clinic/patients" className="ui-btn-secondary">{t("patient.backToList")}</Link></div>
                ) : <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}
            </section>
        );
    }

    const tabs: { key: Tab; label: string; show: boolean }[] = [
        { key: "visits", label: `${t("patient.tab.visits")}${p.counts ? ` (${p.counts.visits})` : ""}`, show: true },
        { key: "reports", label: `${t("patient.tab.reports")}${p.counts ? ` (${p.counts.files})` : ""}`, show: true },
        { key: "bills", label: t("patient.tab.bills"), show: can("billing") },
        { key: "details", label: t("patient.tab.details"), show: true },
        { key: "privacy", label: t("patient.tab.privacy"), show: can("patientDemographics") },
    ];

    return (
        <div className="space-y-4">
            <section className="ui-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start gap-3">
                    <Link href="/hospital/clinic/patients" className="ui-btn-soft ui-btn-sm" aria-label={t("patient.backToList")}><ArrowLeft className="h-4 w-4" /></Link>
                    <div className="min-w-0 flex-1">
                        <h1 className="truncate text-lg font-semibold text-slate-900">{p.name}</h1>
                        <p className="text-sm text-slate-500">
                            {ageSex(p)} · <span className="font-medium text-slate-700">{p.code}</span>
                            {p.bloodGroup && p.bloodGroup !== "unknown" && <> · {p.bloodGroup}</>}
                            {p.mobile && <> · <a className="text-blue-600" href={`tel:${p.mobile}`}><Phone className="inline h-3.5 w-3.5" /> {p.mobile}</a></>}
                        </p>
                        <p className="text-xs text-slate-400">{p.lastVisitAt ? `${t("patient.lastVisit")} ${fmtDate(p.lastVisitAt)}` : t("patient.noVisits")}</p>
                    </div>
                </div>
                {(p.allergies || p.chronicConditions) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                        {p.allergies && (
                            <span className="ui-badge border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700"><AlertTriangle className="h-3.5 w-3.5" /> {t("patient.allergyBadge")}: {p.allergies}</span>
                        )}
                        {p.chronicConditions && (
                            <span className="ui-badge border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-800">{t("patient.chronic")}: {p.chronicConditions}</span>
                        )}
                    </div>
                )}
                {p.consent && !p.consent.treatment && (
                    <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t("patient.consentWithdrawn")}</p>
                )}
            </section>

            <div className="no-scrollbar flex gap-1 overflow-x-auto" role="tablist">
                {tabs.filter((x) => x.show).map((x) => (
                    <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
                        className={`ui-btn ui-btn-sm ${tab === x.key ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>
                        {x.label}
                    </button>
                ))}
            </div>

            {tab === "visits" && <VisitsTab patient={p} onChanged={load} />}
            {tab === "reports" && <ReportsTab patient={p} onChanged={load} />}
            {tab === "bills" && <BillsTab patient={p} />}
            {tab === "details" && <DetailsTab patient={p} onSaved={(np) => setP((old) => (old ? { ...old, ...np } : np))} />}
            {tab === "privacy" && <PrivacyTab patient={p} onChanged={load} />}
        </div>
    );
}
