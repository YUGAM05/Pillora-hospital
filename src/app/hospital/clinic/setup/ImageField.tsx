"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { errMsg } from "../patients/shared";

/** One PNG/JPG image (logo or signature): preview, replace, remove. Uploads at once. */
export default function ImageField({ label, hint, url, uploadPath, disabled, onChanged, tall }: {
    label: string; hint?: string; url: string | null; uploadPath: string; disabled?: boolean;
    onChanged: (data: any) => void; tall?: boolean;
}) {
    const input = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const upload = async (file: File | undefined) => {
        if (!file) return;
        if (!/^image\/(png|jpe?g)$/.test(file.type)) { setError(t("img.type")); return; }
        if (file.size > 1024 * 1024) { setError(t("img.size")); return; }
        setBusy(true); setError("");
        try {
            const form = new FormData();
            form.append("file", file);
            const r = await api.post(uploadPath, form, { headers: { "Content-Type": "multipart/form-data" } });
            onChanged(r.data);
        } catch (e) { setError(errMsg(e)); } finally { setBusy(false); if (input.current) input.current.value = ""; }
    };

    const remove = async () => {
        if (!window.confirm(t("img.removeConfirm"))) return;
        setBusy(true); setError("");
        try { const r = await api.delete(uploadPath); onChanged(r.data); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <div>
            <p className="ui-label">{label}</p>
            <div className="flex flex-wrap items-center gap-3">
                <div className={`flex w-40 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white ${tall ? "h-20" : "h-16"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {url ? <img src={url} alt={label} className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-slate-400">{t("img.none")}</span>}
                </div>
                {!disabled && (
                    <div className="flex gap-1.5">
                        <button type="button" className="ui-btn-secondary ui-btn-sm" disabled={busy} onClick={() => input.current?.click()}>
                            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />} {url ? t("img.replace") : t("img.upload")}
                        </button>
                        {url && <button type="button" className="ui-btn-soft ui-btn-sm text-rose-600" disabled={busy} onClick={remove} aria-label={t("common.remove")}><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                )}
                <input ref={input} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            </div>
            {hint && <p className="ui-hint">{hint}</p>}
            {error && <p className="text-xs text-rose-600" role="alert">{error}</p>}
        </div>
    );
}
