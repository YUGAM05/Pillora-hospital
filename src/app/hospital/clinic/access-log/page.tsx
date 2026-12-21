"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";

interface Row { id: string; at: string; action: string; entity: string; actor: string; actorRole: string; fieldsChanged: string[] }

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default function AccessLogPage() {
    const [rows, setRows] = useState<Row[]>([]);
    const [page, setPage] = useState(1);
    const [more, setMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(async (p: number) => {
        setLoading(true); setError("");
        try {
            const r = await api.get("/clinic/audit", { params: { page: p } });
            setRows((prev) => (p === 1 ? r.data.items : [...prev, ...r.data.items]));
            setMore(r.data.more); setPage(p);
        } catch (e: any) {
            setError(e?.response?.data?.message || t("clinic.loadFailed"));
        } finally { setLoading(false); }
    }, []);

    useEffect(() => { load(1); }, [load]);

    return (
        <section className="ui-card overflow-hidden">
            <div className="p-5">
                <h1 className="ui-title">{t("audit.title")}</h1>
                <p className="ui-subtitle">{t("audit.subtitle")}</p>
            </div>
            {error && <p className="px-5 pb-4 text-sm text-rose-600">{error}</p>}
            {!loading && !error && rows.length === 0 ? (
                <div className="ui-empty m-5 mt-0">{t("audit.empty")}</div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-100">
                        <thead className="bg-slate-50">
                            <tr><th className="ui-th">{t("audit.when")}</th><th className="ui-th">{t("audit.who")}</th><th className="ui-th">{t("audit.what")}</th><th className="ui-th">{t("audit.fields")}</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map((r) => (
                                <tr key={r.id}>
                                    <td className="ui-td whitespace-nowrap">{fmt(r.at)}</td>
                                    <td className="ui-td">{r.actor}<span className="block text-xs text-slate-400">{r.actorRole}</span></td>
                                    <td className="ui-td">{r.action} · {r.entity}</td>
                                    <td className="ui-td text-xs text-slate-500">{r.fieldsChanged.join(", ") || "—"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <div className="flex justify-center p-4">
                {loading ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : more && <button className="ui-btn-secondary ui-btn-sm" onClick={() => load(page + 1)}>{t("audit.more")}</button>}
            </div>
        </section>
    );
}
