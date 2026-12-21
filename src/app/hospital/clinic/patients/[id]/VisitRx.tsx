"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, Loader2, Pencil, Printer, Send } from "lucide-react";
import Link from "next/link";
import api from "@/lib/api";
import { t } from "@/i18n";
import { errMsg } from "../shared";
import { Rx, STATUS_STYLE, SendRxDialog, openRxPdf, rxLabel } from "../../rx/shared";

/**
 * Prescriptions of one visit, shown under the visit. Writers open or start one;
 * the front desk only prints or sends final ones (it never sees the medicines).
 */
export default function VisitRx({ visitId, list, clinical, mayWrite, onChanged }: {
    visitId: string; list: Rx[]; clinical: boolean; mayWrite: boolean; onChanged: () => void;
}) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [sending, setSending] = useState<Rx | null>(null);
    // Newest version first; older versions stay reachable from the prescription page.
    const shown = list.filter((r) => r.status !== "superseded");
    const draft = shown.find((r) => r.status === "draft");

    const start = async () => {
        setBusy(true); setError("");
        try {
            const r = await api.post(`/clinic/visits/${visitId}/prescriptions`);
            router.push(`/hospital/clinic/rx/${r.data.id}`);
        } catch (e) { setError(errMsg(e)); setBusy(false); }
    };

    if (!shown.length && !mayWrite) return null;

    return (
        <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/60 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("rx.short")}</span>
                {shown.map((r) => (
                    <span key={r.id} className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-slate-800">{rxLabel(r)}</span>
                        <span className={`ui-badge ${STATUS_STYLE[r.status]}`}>{t(`rx.status.${r.status}`)}</span>
                        {clinical && (
                            <Link href={`/hospital/clinic/rx/${r.id}`} className="ui-btn-soft ui-btn-sm">
                                {r.status === "draft" ? <><Pencil className="h-3.5 w-3.5" /> {t("rx.continue")}</> : t("rx.open")}
                            </Link>
                        )}
                        {r.status === "final" && (
                            <>
                                <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => openRxPdf(r.id, setError)}><Printer className="h-3.5 w-3.5" /> {t("rx.print")}</button>
                                <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setSending(r)}><Send className="h-3.5 w-3.5" /> {t("rx.send")}</button>
                            </>
                        )}
                    </span>
                ))}
                {mayWrite && !draft && !shown.some((r) => r.status === "final") && (
                    <button type="button" className="ui-btn-primary ui-btn-sm" disabled={busy} onClick={start}>
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FilePlus2 className="h-3.5 w-3.5" />} {t("rx.write")}
                    </button>
                )}
            </div>
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
            {sending && <SendRxDialog rx={sending} onClose={() => setSending(null)} onSent={onChanged} />}
        </div>
    );
}
