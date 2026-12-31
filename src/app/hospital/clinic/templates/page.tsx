"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useClinic } from "../ClinicContext";
import { errMsg } from "../patients/shared";

const SECTIONS = ["chiefComplaint", "examination", "diagnosisText", "advice", "notes"] as const;
type Body = Partial<Record<typeof SECTIONS[number], string>>;
interface Template { id: string; name: string; specialty: string; body: Body; shared: boolean; useCount: number; canEdit: boolean }
interface Draft { id?: string; name: string; specialty: string; body: Body; shared: boolean }

const blank = (): Draft => ({ name: "", specialty: "", body: {}, shared: true });

/** Notes templates: ready text for common visits (e.g. "Viral fever"). */
export default function TemplatesPage() {
    const me = useClinic();
    const isDoctor = me.role === "doctor";
    const [items, setItems] = useState<Template[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [draft, setDraft] = useState<Draft | null>(null);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async () => {
        try {
            const r = await api.get("/clinic/templates", { params: { kind: "notes" } });
            setItems(r.data.items); setError("");
        } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
    }, []);

    useEffect(() => { load(); }, [load]);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!draft) return;
        setSaving(true); setError("");
        try {
            const body = { kind: "notes", name: draft.name, specialty: draft.specialty, body: draft.body, shared: isDoctor ? false : draft.shared };
            if (draft.id) await api.put(`/clinic/templates/${draft.id}`, body);
            else await api.post("/clinic/templates", body);
            setDraft(null); await load();
        } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
    };

    const remove = async (x: Template) => {
        if (!window.confirm(t("templates.removeConfirm", { name: x.name }))) return;
        try { await api.delete(`/clinic/templates/${x.id}`); await load(); } catch (e) { setError(errMsg(e)); }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="ui-title">{t("templates.title")}</h1>
                    <p className="ui-subtitle">{isDoctor ? t("templates.subtitleDoctor") : t("templates.subtitle")}</p>
                </div>
                {!draft && <button className="ui-btn-primary" onClick={() => setDraft(blank())}><Plus className="h-4 w-4" /> {t("templates.new")}</button>}
            </div>

            {draft && (
                <form onSubmit={save} className="ui-card space-y-4 p-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                            <span className="ui-label">{t("templates.name")} *</span>
                            <input className="ui-input" autoFocus maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={t("templates.namePlaceholder")} />
                        </label>
                        <label className="block">
                            <span className="ui-label">{t("templates.specialty")}</span>
                            <input className="ui-input" maxLength={60} value={draft.specialty} onChange={(e) => setDraft({ ...draft, specialty: e.target.value })} />
                        </label>
                    </div>
                    {SECTIONS.map((s) => (
                        <label key={s} className="block">
                            <span className="ui-label">{t(`visit.${s}`)}</span>
                            <textarea className="ui-input" rows={2} maxLength={4000} value={draft.body[s] || ""} onChange={(e) => setDraft({ ...draft, body: { ...draft.body, [s]: e.target.value } })} />
                        </label>
                    ))}
                    {!isDoctor && !draft.id && (
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                            <input type="checkbox" className="h-4 w-4" checked={draft.shared} onChange={(e) => setDraft({ ...draft, shared: e.target.checked })} />
                            {t("templates.shared")}
                        </label>
                    )}
                    <div className="flex justify-end gap-2">
                        <button type="button" className="ui-btn-secondary" onClick={() => setDraft(null)}>{t("common.cancel")}</button>
                        <button type="submit" className="ui-btn-primary" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("common.save")}</button>
                    </div>
                </form>
            )}
            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}

            {loading ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : items.length === 0 ? (
                <div className="ui-empty">{t("templates.none")}</div>
            ) : (
                <ul className="ui-card divide-y divide-slate-100">
                    {items.map((x) => (
                        <li key={x.id} className="flex items-center gap-3 px-4 py-3">
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-slate-900">{x.name}{x.specialty && <span className="text-slate-500"> · {x.specialty}</span>}</p>
                                <p className="truncate text-xs text-slate-500">
                                    {x.shared ? t("templates.isShared") : t("templates.isPersonal")} · {t("templates.used", { n: x.useCount })}
                                </p>
                            </div>
                            {x.canEdit && (
                                <>
                                    <button className="ui-btn-soft ui-btn-sm" onClick={() => setDraft({ id: x.id, name: x.name, specialty: x.specialty, body: x.body, shared: x.shared })}><Pencil className="h-3.5 w-3.5" /> {t("common.edit")}</button>
                                    <button className="ui-btn-soft ui-btn-sm text-rose-600" onClick={() => remove(x)} aria-label={t("common.remove")}><Trash2 className="h-3.5 w-3.5" /></button>
                                </>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
