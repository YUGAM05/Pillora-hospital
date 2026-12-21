"use client";

import { useEffect, useState } from "react";
import { Loader2, Check } from "lucide-react";
import ImageField from "./ImageField";
import ShareLinks from "./ShareLinks";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan } from "../ClinicContext";

interface Settings {
    gstEnabled: boolean; gstin?: string; invoicePrefix: string; upiVpa?: string; upiPayeeName?: string;
    letterhead?: { clinicName?: string; tagline?: string; address?: string; phone?: string; email?: string };
    smsFallback: boolean; linkExpiryDays: number; defaultLanguage: "en" | "hi" | "gu";
    publicBookingEnabled?: boolean;
}

const fyNow = () => {
    const d = new Date(Date.now() + 5.5 * 3600 * 1000);
    const y = d.getUTCMonth() + 1 >= 4 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
    return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
};

export default function ClinicSetupPage() {
    const can = useCan();
    const editable = can("clinicSettings");
    const [s, setS] = useState<Settings | null>(null);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [logo, setLogo] = useState<string | null>(null);

    useEffect(() => {
        api.get("/clinic/settings", { quietForbidden: true } as any)
            .then((r) => setS(r.data))
            .catch((e) => setError(e?.response?.data?.message || t("clinic.loadFailed")));
        api.get("/clinic/settings/logo").then((r) => setLogo(r.data.url || null)).catch(() => {});
    }, []);

    const set = (patch: Partial<Settings>) => { setSaved(false); setS((x) => (x ? { ...x, ...patch } : x)); };
    const setLh = (patch: Record<string, string>) => set({ letterhead: { ...(s?.letterhead || {}), ...patch } });

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!s) return;
        setSaving(true); setError("");
        try {
            const r = await api.put("/clinic/settings", s);
            setS(r.data); setSaved(true);
        } catch (err: any) {
            setError(err?.response?.data?.message || t("clinic.loadFailed"));
        } finally { setSaving(false); }
    };

    if (!s) {
        return <section className="ui-card p-5">{error ? <p className="text-sm text-rose-600">{error}</p> : <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}</section>;
    }

    return (
        <div className="space-y-4">
        <form onSubmit={save} className="space-y-4">
            <div>
                <h1 className="ui-title">{t("setup.title")}</h1>
                <p className="ui-subtitle">{editable ? t("setup.subtitle") : t("setup.readOnly")}</p>
            </div>

            <fieldset disabled={!editable} className="space-y-4">
                <section className="ui-card space-y-4 p-5">
                    <h2 className="text-sm font-semibold text-slate-900">{t("setup.billing")}</h2>
                    <label className="flex items-start gap-3">
                        <input type="checkbox" className="mt-1 h-4 w-4" checked={s.gstEnabled} onChange={(e) => set({ gstEnabled: e.target.checked })} />
                        <span><span className="text-sm font-medium text-slate-800">{t("setup.gstEnabled")}</span><span className="ui-hint block">{t("setup.gstHint")}</span></span>
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="ui-label" htmlFor="gstin">{t("setup.gstin")}</label>
                            <input id="gstin" className="ui-input uppercase" maxLength={15} value={s.gstin || ""} onChange={(e) => set({ gstin: e.target.value })} placeholder="24ABCDE1234F1Z5" />
                        </div>
                        <div>
                            <label className="ui-label" htmlFor="prefix">{t("setup.invoicePrefix")}</label>
                            <input id="prefix" className="ui-input" maxLength={10} value={s.invoicePrefix} onChange={(e) => set({ invoicePrefix: e.target.value })} />
                            <p className="ui-hint">{t("setup.invoicePrefixHint", { example: `${s.invoicePrefix || "INV"}/${fyNow()}/000001` })}</p>
                        </div>
                        <div>
                            <label className="ui-label" htmlFor="vpa">{t("setup.upiVpa")}</label>
                            <input id="vpa" className="ui-input" value={s.upiVpa || ""} onChange={(e) => set({ upiVpa: e.target.value })} placeholder="clinic@okhdfc" />
                        </div>
                        <div>
                            <label className="ui-label" htmlFor="payee">{t("setup.upiPayeeName")}</label>
                            <input id="payee" className="ui-input" maxLength={100} value={s.upiPayeeName || ""} onChange={(e) => set({ upiPayeeName: e.target.value })} />
                        </div>
                    </div>
                </section>

                <section className="ui-card space-y-4 p-5">
                    <h2 className="text-sm font-semibold text-slate-900">{t("setup.letterhead")}</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {([["clinicName", 120], ["tagline", 160], ["phone", 40], ["email", 120]] as const).map(([k, max]) => (
                            <div key={k}>
                                <label className="ui-label" htmlFor={`lh-${k}`}>{t(`setup.${k}`)}</label>
                                <input id={`lh-${k}`} className="ui-input" maxLength={max} value={(s.letterhead as any)?.[k] || ""} onChange={(e) => setLh({ [k]: e.target.value })} />
                            </div>
                        ))}
                        <div className="sm:col-span-2">
                            <label className="ui-label" htmlFor="lh-address">{t("setup.address")}</label>
                            <textarea id="lh-address" rows={2} className="ui-input" maxLength={300} value={s.letterhead?.address || ""} onChange={(e) => setLh({ address: e.target.value })} />
                        </div>
                    </div>
                    <ImageField label={t("setup.logo")} hint={t("setup.logoHint")} url={logo} disabled={!editable}
                        uploadPath="/clinic/settings/logo" onChanged={(d) => setLogo(d?.url ?? null)} />
                </section>

                <section className="ui-card space-y-4 p-5">
                    <h2 className="text-sm font-semibold text-slate-900">{t("setup.booking")}</h2>
                    <label className="flex items-start gap-3">
                        <input type="checkbox" className="mt-1 h-4 w-4" checked={!!s.publicBookingEnabled} onChange={(e) => set({ publicBookingEnabled: e.target.checked })} />
                        <span><span className="text-sm font-medium text-slate-800">{t("setup.publicBooking")}</span><span className="ui-hint block">{t("setup.publicBookingHint")}</span></span>
                    </label>
                </section>

                <section className="ui-card space-y-4 p-5">
                    <h2 className="text-sm font-semibold text-slate-900">{t("setup.messages")}</h2>
                    <label className="flex items-start gap-3">
                        <input type="checkbox" className="mt-1 h-4 w-4" checked={s.smsFallback} onChange={(e) => set({ smsFallback: e.target.checked })} />
                        <span><span className="text-sm font-medium text-slate-800">{t("setup.smsFallback")}</span><span className="ui-hint block">{t("setup.smsFallbackHint")}</span></span>
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="ui-label" htmlFor="expiry">{t("setup.linkExpiryDays")}</label>
                            <input id="expiry" type="number" min={1} max={365} className="ui-input" value={s.linkExpiryDays} onChange={(e) => set({ linkExpiryDays: Number(e.target.value) })} />
                        </div>
                        <div>
                            <label className="ui-label" htmlFor="lang">{t("setup.defaultLanguage")}</label>
                            <select id="lang" className="ui-input" value={s.defaultLanguage} onChange={(e) => set({ defaultLanguage: e.target.value as any })}>
                                <option value="en">English</option>
                                <option value="hi">हिन्दी (Hindi)</option>
                                <option value="gu">ગુજરાતી (Gujarati)</option>
                            </select>
                        </div>
                    </div>
                </section>
            </fieldset>

            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            {editable && (
                <div className="flex items-center gap-3">
                    <button type="submit" className="ui-btn-primary" disabled={saving}>
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {t("setup.save")}
                    </button>
                    {saved && <span className="flex items-center gap-1 text-sm text-emerald-700"><Check className="h-4 w-4" /> {t("setup.saved")}</span>}
                </div>
            )}
        </form>
        <ShareLinks key={saved ? "after-save" : "before-save"} canRotate={editable} />
        </div>
    );
}
