"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, Loader2, Trash2, X } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { errMsg, fmtDateTime } from "../patients/shared";

interface Req {
    id: string; kind: "export" | "delete"; status: "open" | "done" | "rejected"; note: string; requestedVia: string;
    createdAt: string; handledAt: string | null; patient: { id: string; name: string; code: string };
}

/** Owner: carry out patients' DPDP requests (copy of data, deletion). */
export default function DataRequestsPage() {
    const [status, setStatus] = useState<Req["status"]>("open");
    const [items, setItems] = useState<Req[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true); setError("");
        try {
            const r = await api.get("/clinic/data-requests", { params: { status } });
            setItems(r.data.items);
        } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
    }, [status]);

    useEffect(() => { load(); }, [load]);

    const runExport = async (r: Req) => {
        setBusy(r.id); setError("");
        try {
            const res = await api.post(`/clinic/data-requests/${r.id}/export`);
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `${r.patient.code || "patient"}-data.json`;
            a.click();
            URL.revokeObjectURL(a.href);
            await load();
        } catch (e) { setError(errMsg(e)); } finally { setBusy(""); }
    };

    const runDelete = async (r: Req) => {
        const typed = window.prompt(t("requests.deletePrompt", { name: r.patient.name, code: r.patient.code }));
        if (typed === null) return;
        setBusy(r.id); setError("");
        try {
            await api.post(`/clinic/data-requests/${r.id}/delete`, { confirmCode: typed });
            await load();
        } catch (e) { setError(errMsg(e)); } finally { setBusy(""); }
    };

    const reject = async (r: Req) => {
        const note = window.prompt(t("requests.rejectPrompt"));
        if (note === null) return;
        setBusy(r.id); setError("");
        try { await api.post(`/clinic/data-requests/${r.id}/reject`, { note }); await load(); } catch (e) { setError(errMsg(e)); } finally { setBusy(""); }
    };

    return (
        <div className="space-y-4">
            <div>
                <h1 className="ui-title">{t("requests.title")}</h1>
                <p className="ui-subtitle">{t("requests.subtitle")}</p>
            </div>
            <div className="ui-segmented">
                {(["open", "done", "rejected"] as const).map((s) => (
                    <button key={s} className={`ui-segment ${status === s ? "ui-segment-active" : ""}`} onClick={() => setStatus(s)}>{t(`requests.status.${s}`)}</button>
                ))}
            </div>
            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            {loading ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : items.length === 0 ? (
                <div className="ui-empty">{t("requests.none")}</div>
            ) : (
                <ul className="ui-card divide-y divide-slate-100">
                    {items.map((r) => (
                        <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-slate-900">
                                    {t(`requests.kind.${r.kind}`)} ·{" "}
                                    {r.status === "open" ? <Link className="text-blue-600 hover:underline" href={`/hospital/clinic/patients/${r.patient.id}`}>{r.patient.name}</Link> : r.patient.name}
                                    <span className="text-slate-500"> ({r.patient.code})</span>
                                </p>
                                <p className="text-xs text-slate-500">{fmtDateTime(r.createdAt)}{r.note ? ` · ${r.note}` : ""}{r.handledAt ? ` · ${t("requests.handled", { at: fmtDateTime(r.handledAt) })}` : ""}</p>
                            </div>
                            {r.status === "open" && (
                                <div className="flex gap-1">
                                    {r.kind === "export" ? (
                                        <button className="ui-btn-primary ui-btn-sm" disabled={busy === r.id} onClick={() => runExport(r)}><Download className="h-3.5 w-3.5" /> {t("requests.download")}</button>
                                    ) : (
                                        <button className="ui-btn-danger ui-btn-sm" disabled={busy === r.id} onClick={() => runDelete(r)}><Trash2 className="h-3.5 w-3.5" /> {t("requests.delete")}</button>
                                    )}
                                    <button className="ui-btn-soft ui-btn-sm" disabled={busy === r.id} onClick={() => reject(r)}><X className="h-3.5 w-3.5" /> {t("requests.reject")}</button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
