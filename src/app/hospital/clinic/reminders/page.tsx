"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, MessageCircle, MessageSquareText, Plus, RotateCcw, Search, X } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan } from "../ClinicContext";
import { errMsg, fmtDateTime, isoDay } from "../patients/shared";
import { addDays } from "../queue/shared";

type Kind = "confirmation" | "reminder_24h" | "reminder_2h" | "followup";
interface Tpl { kind: Kind; waTemplate: string; waLanguage: string; waParams: string[]; smsText: string; isDefault: boolean }
interface Switches { confirmation: boolean; before24h: boolean; before2h: boolean; followUp: boolean; followUpDaysBefore: number; followUpHour: number }
interface Settings {
    switches: Switches; smsFallback: boolean; templates: Tpl[]; placeholders: string[];
    limits: { smsText: number; waParams: number }; sample: Record<string, string>; channels: { whatsapp: boolean; sms: boolean };
}
interface Row {
    id: string; at: string; kind: Kind; channel: "whatsapp" | "sms"; status: string; statusAt: string | null; error: string | null;
    to4: string | null; fallback: boolean; patient: { id: string | null; name: string; code: string | null } | null; appointmentAt: string | null;
}
interface Log { items: Row[]; more: boolean; summary: Record<"total" | "sent" | "delivered" | "read" | "failed" | "skipped", number> }

const KINDS: Kind[] = ["confirmation", "reminder_24h", "reminder_2h", "followup"];
const fill = (text: string, vars: Record<string, string>) => text.replace(/\{([a-zA-Z]+)\}/g, (_, k) => vars[k] ?? "");

/** Patient reminders: what goes out and when (owner), and what happened to each message (desk + owner). */
export default function RemindersPage() {
    const can = useCan();
    const canEdit = can("clinicSettings");
    const [tab, setTab] = useState<"log" | "settings">("log");
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
                <div className="mr-auto">
                    <h1 className="ui-title">{t("nav.reminders")}</h1>
                    <p className="ui-subtitle">{t("rem.subtitle")}</p>
                </div>
                {canEdit && (
                    <div className="ui-segmented">
                        <button type="button" className={`ui-segment ${tab === "log" ? "ui-segment-active" : ""}`} onClick={() => setTab("log")}>{t("rem.tab.log")}</button>
                        <button type="button" className={`ui-segment ${tab === "settings" ? "ui-segment-active" : ""}`} onClick={() => setTab("settings")}>{t("rem.tab.settings")}</button>
                    </div>
                )}
            </div>
            {tab === "log" || !canEdit ? <DeliveryLog /> : <ReminderSettings />}
        </div>
    );
}

// ---------------------------------------------------------------- delivery log

type Preset = "today" | "yesterday" | "week" | "custom";
const STATUS_FILTERS = ["", "delivered", "failed", "skipped"] as const;
const EXPLAINED = ["skipped_consent", "skipped_no_mobile", "skipped_booked", "skipped_quota", "dry_run"];

const statusTone = (s: string) =>
    s === "read" || s === "delivered" ? "bg-emerald-50 text-emerald-700"
        : s === "failed" || s === "send_error" ? "bg-rose-50 text-rose-700"
            : s.startsWith("skipped") ? "bg-amber-50 text-amber-800"
                : "bg-slate-100 text-slate-700";

function DeliveryLog() {
    const today = isoDay();
    const [preset, setPreset] = useState<Preset>("today");
    const [[from, to], setRange] = useState<[string, string]>([today, today]);
    const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("");
    const [kind, setKind] = useState("");
    const [q, setQ] = useState("");
    const [query, setQuery] = useState("");
    const [log, setLog] = useState<Log | null>(null);
    const [page, setPage] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => { const h = setTimeout(() => setQuery(q.trim()), 300); return () => clearTimeout(h); }, [q]);

    const load = useCallback(async (p: number) => {
        setLoading(true); setError("");
        try {
            const x = await api.get("/clinic/reminders/log", { params: { from, to, page: p, ...(status ? { status } : {}), ...(kind ? { kind } : {}), ...(query ? { q: query } : {}) } });
            setLog((prev) => (p === 0 || !prev ? x.data : { ...x.data, items: [...prev.items, ...x.data.items] }));
            setPage(p);
        } catch (e) { setError(errMsg(e)); if (p === 0) setLog(null); } finally { setLoading(false); }
    }, [from, to, status, kind, query]);
    useEffect(() => { load(0); }, [load]);

    const choose = (p: Preset) => {
        setPreset(p);
        if (p === "today") setRange([today, today]);
        if (p === "yesterday") setRange([addDays(today, -1), addDays(today, -1)]);
        if (p === "week") setRange([addDays(today, -6), today]);
    };

    const s = log?.summary;
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <div className="ui-segmented">
                    {(["today", "yesterday", "week", "custom"] as Preset[]).map((p) => (
                        <button key={p} type="button" className={`ui-segment ${preset === p ? "ui-segment-active" : ""}`} onClick={() => choose(p)}>{t(`rep.preset.${p}`)}</button>
                    ))}
                </div>
                {preset === "custom" && (
                    <>
                        <input type="date" className="ui-input w-40" value={from} max={to} onChange={(e) => e.target.value && setRange([e.target.value, to])} aria-label={t("rep.from")} />
                        <span className="text-slate-400">–</span>
                        <input type="date" className="ui-input w-40" value={to} min={from} onChange={(e) => e.target.value && setRange([from, e.target.value])} aria-label={t("rep.to")} />
                    </>
                )}
                <select className="ui-input w-44" value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t("rem.message")}>
                    <option value="">{t("rem.allMessages")}</option>
                    {KINDS.map((k) => <option key={k} value={k}>{t(`rem.kind.${k}`)}</option>)}
                </select>
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input className="ui-input w-56 pl-9" placeholder={t("rem.searchPatient")} value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
            </div>

            <div className="flex flex-wrap gap-2">
                {STATUS_FILTERS.map((f) => {
                    const n = !s ? null : f === "" ? s.total : s[f];
                    return (
                        <button key={f || "all"} type="button" onClick={() => setStatus(f)}
                            className={`ui-btn ui-btn-sm ${status === f ? "bg-blue-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>
                            {t(`rem.filter.${f || "all"}`)}{n !== null && <span className="ml-1 opacity-70">{n}</span>}
                        </button>
                    );
                })}
            </div>

            {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</p>}

            <section className="ui-card overflow-x-auto">
                {loading && !log ? <div className="flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
                    : !log?.items.length ? <p className="ui-empty">{t("rem.noMessages")}</p> : (
                        <table className="w-full min-w-[720px] text-sm">
                            <thead><tr>
                                <th className="ui-th text-left">{t("rem.when")}</th>
                                <th className="ui-th text-left">{t("rem.patient")}</th>
                                <th className="ui-th text-left">{t("rem.message")}</th>
                                <th className="ui-th text-left">{t("rem.status")}</th>
                                <th className="ui-th text-left">{t("rem.details")}</th>
                            </tr></thead>
                            <tbody>
                                {log.items.map((r) => (
                                    <tr key={r.id} className="border-t border-slate-100 align-top">
                                        <td className="ui-td whitespace-nowrap text-slate-600">{fmtDateTime(r.at)}</td>
                                        <td className="ui-td">
                                            {r.patient?.id ? <Link href={`/hospital/clinic/patients/${r.patient.id}`} className="font-medium text-slate-900 hover:text-blue-700">{r.patient.name}</Link>
                                                : <span className="font-medium text-slate-900">{r.patient?.name || "—"}</span>}
                                            <p className="ui-hint">{[r.patient?.code, r.to4 ? `•••• ${r.to4}` : null].filter(Boolean).join(" · ")}</p>
                                        </td>
                                        <td className="ui-td">
                                            <span className="inline-flex items-center gap-1.5">
                                                {r.channel === "sms" ? <MessageSquareText className="h-4 w-4 text-slate-500" /> : <MessageCircle className="h-4 w-4 text-emerald-600" />}
                                                {t(`rem.kind.${r.kind}`)}
                                            </span>
                                            <p className="ui-hint">{r.channel === "sms" ? (r.fallback ? t("rem.smsFallback") : "SMS") : "WhatsApp"}{r.appointmentAt ? ` · ${t("rem.forAppt", { when: fmtDateTime(r.appointmentAt) })}` : ""}</p>
                                        </td>
                                        <td className="ui-td"><span className={`ui-badge ${statusTone(r.status)}`}>{t(`rem.status.${r.status}`)}</span></td>
                                        <td className="ui-td max-w-xs text-slate-600">
                                            {r.error ? <span className="text-rose-700">{r.error}</span> : EXPLAINED.includes(r.status) ? t(`rem.why.${r.status}`) : r.statusAt && r.statusAt !== r.at ? t("rem.updated", { when: fmtDateTime(r.statusAt) }) : ""}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
            </section>
            {log?.more && (
                <div className="flex justify-center">
                    <button type="button" className="ui-btn-secondary" disabled={loading} onClick={() => load(page + 1)}>
                        {loading && <Loader2 className="h-4 w-4 animate-spin" />} {t("rem.loadMore")}
                    </button>
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------------- settings (owner)

function Toggle({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
    return (
        <label className="flex cursor-pointer items-start gap-3 py-2">
            <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
                className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-blue-600" : "bg-slate-300"} disabled:opacity-50`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
            </button>
            <span><span className="block text-sm font-medium text-slate-900">{label}</span>{hint && <span className="ui-hint">{hint}</span>}</span>
        </label>
    );
}

function ReminderSettings() {
    const [s, setS] = useState<Settings | null>(null);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);

    useEffect(() => { api.get("/clinic/reminders/settings").then((x) => setS(x.data)).catch((e) => setError(errMsg(e))); }, []);

    const save = async (body: any) => {
        setSaving(true); setError(""); setSaved(false);
        try { setS((await api.put("/clinic/reminders/settings", body)).data); setSaved(true); setTimeout(() => setSaved(false), 1500); }
        catch (e) { setError(errMsg(e)); } finally { setSaving(false); }
    };
    const sw = (patch: Partial<Switches>) => save({ switches: patch });

    if (!s) return error ? <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</p>
        : <div className="ui-card flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>;

    return (
        <div className="space-y-4">
            {!s.channels.whatsapp && <p className="rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-800">{t("rem.waNotConnected")}</p>}
            {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</p>}

            <section className="ui-card p-4">
                <div className="flex items-center gap-2">
                    <h2 className="mr-auto text-sm font-semibold text-slate-900">{t("rem.whenToSend")}</h2>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : saved && <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><Check className="h-3.5 w-3.5" />{t("rem.saved")}</span>}
                </div>
                <div className="mt-1 grid gap-x-6 sm:grid-cols-2">
                    <Toggle on={s.switches.confirmation} onChange={(v) => sw({ confirmation: v })} label={t("rem.kind.confirmation")} hint={t("rem.hint.confirmation")} disabled={saving} />
                    <Toggle on={s.switches.before24h} onChange={(v) => sw({ before24h: v })} label={t("rem.kind.reminder_24h")} hint={t("rem.hint.reminder_24h")} disabled={saving} />
                    <Toggle on={s.switches.before2h} onChange={(v) => sw({ before2h: v })} label={t("rem.kind.reminder_2h")} hint={t("rem.hint.reminder_2h")} disabled={saving} />
                    <div>
                        <Toggle on={s.switches.followUp} onChange={(v) => sw({ followUp: v })} label={t("rem.kind.followup")} hint={t("rem.hint.followup")} disabled={saving} />
                        {s.switches.followUp && (
                            <div className="ml-14 flex flex-wrap items-center gap-2 text-sm text-slate-700">
                                <select className="ui-input w-auto" value={s.switches.followUpDaysBefore} disabled={saving} onChange={(e) => sw({ followUpDaysBefore: Number(e.target.value) })} aria-label={t("rem.daysBefore")}>
                                    {[0, 1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{d === 0 ? t("rem.onTheDay") : t("rem.nDaysBefore", { n: d })}</option>)}
                                </select>
                                <span>{t("rem.at")}</span>
                                <select className="ui-input w-auto" value={s.switches.followUpHour} disabled={saving} onChange={(e) => sw({ followUpHour: Number(e.target.value) })} aria-label={t("rem.hour")}>
                                    {Array.from({ length: 14 }, (_, i) => i + 7).map((h) => <option key={h} value={h}>{`${((h + 11) % 12) + 1}:00 ${h < 12 ? "AM" : "PM"}`}</option>)}
                                </select>
                            </div>
                        )}
                    </div>
                </div>
                <div className="mt-2 border-t border-slate-100 pt-2">
                    <Toggle on={s.smsFallback} onChange={(v) => save({ smsFallback: v })} label={t("rem.smsFallbackLabel")} hint={t("rem.smsFallbackHint")} disabled={saving} />
                    {s.smsFallback && !s.channels.sms && <p className="ml-14 text-xs text-amber-800">{t("rem.smsNotConnected")}</p>}
                </div>
            </section>

            <div>
                <h2 className="text-sm font-semibold text-slate-900">{t("rem.wording")}</h2>
                <p className="ui-hint">{t("rem.wordingHint")}</p>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
                {s.templates.map((tpl) => <TemplateCard key={tpl.kind} tpl={tpl} settings={s} onSaved={setS} />)}
            </div>
        </div>
    );
}

function TemplateCard({ tpl, settings, onSaved }: { tpl: Tpl; settings: Settings; onSaved: (s: Settings) => void }) {
    const [d, setD] = useState(tpl);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [done, setDone] = useState(false);
    const smsRef = useRef<HTMLTextAreaElement>(null);
    useEffect(() => { setD(tpl); }, [tpl]);

    const dirty = d.waTemplate !== tpl.waTemplate || d.waLanguage !== tpl.waLanguage || d.smsText !== tpl.smsText || d.waParams.join() !== tpl.waParams.join();
    const label = (p: string) => t(`rem.ph.${p}`);
    const insert = (p: string) => {
        const el = smsRef.current; const token = `{${p}}`;
        const at = el?.selectionStart ?? d.smsText.length; const end = el?.selectionEnd ?? at;
        setD({ ...d, smsText: d.smsText.slice(0, at) + token + d.smsText.slice(end) });
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + token.length, at + token.length); });
    };
    const run = async (fn: () => Promise<any>) => {
        setBusy(true); setError(""); setDone(false);
        try { onSaved((await fn()).data); setDone(true); setTimeout(() => setDone(false), 1500); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
    };
    const preview = fill(d.smsText, settings.sample);
    const parts = Math.max(1, Math.ceil(preview.length / 160));

    return (
        <section className="ui-card space-y-3 p-4">
            <div className="flex items-center gap-2">
                <h3 className="mr-auto font-semibold text-slate-900">{t(`rem.kind.${tpl.kind}`)}</h3>
                {tpl.isDefault ? <span className="ui-badge bg-slate-100 text-slate-600">{t("rem.default")}</span> : <span className="ui-badge bg-blue-50 text-blue-700">{t("rem.custom")}</span>}
            </div>

            <div className="grid gap-2 sm:grid-cols-[1fr_7rem]">
                <label className="block"><span className="ui-label">{t("rem.waTemplate")}</span>
                    <input className="ui-input font-mono" value={d.waTemplate} onChange={(e) => setD({ ...d, waTemplate: e.target.value.trim() })} /></label>
                <label className="block"><span className="ui-label">{t("rem.language")}</span>
                    <input className="ui-input font-mono" value={d.waLanguage} onChange={(e) => setD({ ...d, waLanguage: e.target.value.trim() })} /></label>
            </div>
            <div>
                <span className="ui-label">{t("rem.waValues")}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                    {d.waParams.map((p, i) => (
                        <span key={i} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 py-0.5 pl-2 pr-1 text-xs text-emerald-800">
                            <span className="font-mono text-emerald-600">{`{{${i + 1}}}`}</span>
                            <select className="bg-transparent text-xs font-medium focus:outline-none" value={p} aria-label={`{{${i + 1}}}`}
                                onChange={(e) => setD({ ...d, waParams: d.waParams.map((x, j) => (j === i ? e.target.value : x)) })}>
                                {settings.placeholders.map((o) => <option key={o} value={o}>{label(o)}</option>)}
                            </select>
                            <button type="button" className="rounded p-0.5 hover:bg-emerald-100" aria-label={t("rem.remove")} onClick={() => setD({ ...d, waParams: d.waParams.filter((_, j) => j !== i) })}><X className="h-3 w-3" /></button>
                        </span>
                    ))}
                    {d.waParams.length < settings.limits.waParams && (
                        <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setD({ ...d, waParams: [...d.waParams, "patient"] })}><Plus className="h-3.5 w-3.5" />{t("rem.addValue")}</button>
                    )}
                </div>
                <p className="ui-hint mt-1">{d.waParams.map((p, i) => `{{${i + 1}}} ${settings.sample[p] || "-"}`).join(" · ") || t("rem.noValues")}</p>
            </div>

            <div>
                <span className="ui-label">{t("rem.smsText")}</span>
                <textarea ref={smsRef} className="ui-input min-h-[72px]" maxLength={settings.limits.smsText} value={d.smsText} onChange={(e) => setD({ ...d, smsText: e.target.value })} />
                <div className="mt-1 flex flex-wrap gap-1">
                    {settings.placeholders.map((p) => (
                        <button key={p} type="button" className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700 hover:bg-slate-200" onClick={() => insert(p)} title={`{${p}}`}>+ {label(p)}</button>
                    ))}
                </div>
                <div className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
                    <p className="ui-hint mb-0.5">{t("rem.preview")} · {t("rem.chars", { n: preview.length, parts })}</p>
                    {preview || "—"}
                </div>
            </div>

            {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
            <div className="flex items-center gap-2">
                <button type="button" className="ui-btn-primary ui-btn-sm" disabled={!dirty || busy}
                    onClick={() => run(() => api.put(`/clinic/reminders/templates/${tpl.kind}`, { waTemplate: d.waTemplate, waLanguage: d.waLanguage, waParams: d.waParams, smsText: d.smsText }))}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {t("rem.save")}
                </button>
                {dirty && <button type="button" className="ui-btn-secondary ui-btn-sm" disabled={busy} onClick={() => setD(tpl)}>{t("rem.undo")}</button>}
                {!tpl.isDefault && !dirty && (
                    <button type="button" className="ui-btn-secondary ui-btn-sm" disabled={busy} onClick={() => run(() => api.delete(`/clinic/reminders/templates/${tpl.kind}`))}>
                        <RotateCcw className="h-4 w-4" /> {t("rem.reset")}
                    </button>
                )}
                {done && <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><Check className="h-3.5 w-3.5" />{t("rem.saved")}</span>}
            </div>
        </section>
    );
}
