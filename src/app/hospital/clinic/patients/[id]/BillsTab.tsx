"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { PatientFull, errMsg, fmtDate } from "../shared";
import { InvoiceSummary, STATUS_STYLE, rs } from "../../billing/shared";

/** A patient's bills, newest first, with what they still owe. */
export default function BillsTab({ patient }: { patient: PatientFull }) {
    const [items, setItems] = useState<InvoiceSummary[] | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        api.get(`/clinic/patients/${patient.id}/invoices`).then((r) => setItems(r.data.items || [])).catch((e) => { setError(errMsg(e)); setItems([]); });
    }, [patient.id]);

    const due = (items || []).filter((i) => i.status !== "cancelled").reduce((a, i) => a + i.duePaise, 0);

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
                {due > 0 && <p className="mr-auto rounded-xl bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700">{t("bill.patientOwes", { amount: rs(due) })}</p>}
                <Link href={`/hospital/clinic/billing/new?patientId=${patient.id}`} className="ui-btn-primary ui-btn-sm ml-auto"><Plus className="h-4 w-4" /> {t("bill.new")}</Link>
            </div>
            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            <section className="ui-card overflow-hidden">
                {items === null ? <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
                    : items.length === 0 ? <p className="ui-empty">{t("bill.noneForPatient")}</p> : (
                        <ul className="divide-y divide-slate-100">
                            {items.map((i) => (
                                <li key={i.id}>
                                    <Link href={`/hospital/clinic/billing/${i.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-slate-50">
                                        <span className="mr-auto text-sm"><span className="font-medium text-slate-900">{i.invoiceNumber}</span> <span className="text-xs text-slate-500">{fmtDate(i.invoiceDate)}{i.doctorName ? ` · Dr. ${i.doctorName}` : ""}</span></span>
                                        <span className={`ui-badge ${STATUS_STYLE[i.status]}`}>{t(`bill.status.${i.status}`)}</span>
                                        <span className="w-24 text-right text-sm font-semibold">{rs(i.totalPaise)}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
            </section>
        </div>
    );
}
