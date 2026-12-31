"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { errMsg } from "../patients/shared";
import ImageField from "../setup/ImageField";

interface Profile { id: string; name: string; qualification: string; registrationNumber: string; signatureUrl: string | null }

/** What the printed prescription says about the doctor: degrees, registration number, signature. */
export default function RxDetails({ doctorId }: { doctorId: string }) {
    const [p, setP] = useState<Profile | null>(null);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        api.get(`/clinic/doctors/${doctorId}/profile`).then((r) => setP(r.data)).catch((e) => setError(errMsg(e)));
    }, [doctorId]);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!p) return;
        setSaving(true); setError(""); setSaved(false);
        try {
            const r = await api.put(`/clinic/doctors/${doctorId}/profile`, { qualification: p.qualification, registrationNumber: p.registrationNumber });
            setP(r.data); setSaved(true);
        } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
    };

    if (!p) return error ? <p className="text-sm text-rose-600">{error}</p> : null;

    return (
        <section className="ui-card space-y-4 p-5">
            <div>
                <h2 className="text-sm font-semibold text-slate-900">{t("rxd.title")}</h2>
                <p className="ui-hint">{t("rxd.hint")}</p>
            </div>
            <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
                <div>
                    <label className="ui-label" htmlFor="rxd-q">{t("rxd.qualification")}</label>
                    <input id="rxd-q" className="ui-input" maxLength={120} placeholder="MBBS, MD (Medicine)" value={p.qualification} onChange={(e) => setP({ ...p, qualification: e.target.value })} />
                </div>
                <div>
                    <label className="ui-label" htmlFor="rxd-reg">{t("rxd.registration")}</label>
                    <input id="rxd-reg" className="ui-input" maxLength={60} placeholder="G-12345" value={p.registrationNumber} onChange={(e) => setP({ ...p, registrationNumber: e.target.value })} />
                </div>
                <div className="flex items-center gap-3 sm:col-span-2">
                    <button type="submit" className="ui-btn-secondary" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("common.save")}</button>
                    {saved && <span className="flex items-center gap-1 text-sm text-emerald-700"><Check className="h-4 w-4" /> {t("setup.saved")}</span>}
                </div>
            </form>
            <ImageField label={t("rxd.signature")} hint={t("rxd.signatureHint")} url={p.signatureUrl} tall
                uploadPath={`/clinic/doctors/${doctorId}/signature`} onChanged={(d) => setP((cur) => (cur ? { ...cur, signatureUrl: d.signatureUrl ?? null } : cur))} />
            {!p.registrationNumber && <p className="text-xs text-amber-700">{t("rxd.regMissing")}</p>}
            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
        </section>
    );
}
