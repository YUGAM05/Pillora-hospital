"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { errMsg } from "../patients/shared";

interface Links { bookingEnabled: boolean; bookingUrl: string | null; bookingQrSvg: string | null; queueScreenUrl: string | null }

function CopyField({ value }: { value: string }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* select by hand */ }
    };
    return (
        <div className="flex gap-2">
            <input readOnly className="ui-input font-mono text-xs" value={value} onFocus={(e) => e.target.select()} />
            <button type="button" className="ui-btn-soft ui-btn-sm" onClick={copy} aria-label={t("links.copy")}>{copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}</button>
            <a className="ui-btn-soft ui-btn-sm" href={value} target="_blank" rel="noopener noreferrer" aria-label={t("links.open")}><ExternalLink className="h-4 w-4" /></a>
        </div>
    );
}

/** Online booking link + QR for the reception desk, and the waiting-room TV link. */
export default function ShareLinks({ canRotate }: { canRotate: boolean }) {
    const [links, setLinks] = useState<Links | null>(null);
    const [error, setError] = useState("");
    const [rotating, setRotating] = useState(false);

    useEffect(() => {
        api.get("/clinic/share-links", { quietForbidden: true } as any).then((r) => setLinks(r.data)).catch((e) => setError(errMsg(e)));
    }, []);

    const rotate = async () => {
        if (links?.queueScreenUrl && !window.confirm(t("links.rotateConfirm"))) return;
        setRotating(true); setError("");
        try {
            const r = await api.post("/clinic/queue-screen-link");
            setLinks((l) => (l ? { ...l, queueScreenUrl: r.data.queueScreenUrl } : l));
        } catch (e) { setError(errMsg(e)); } finally { setRotating(false); }
    };

    const downloadQr = () => {
        if (!links?.bookingQrSvg) return;
        const url = URL.createObjectURL(new Blob([links.bookingQrSvg], { type: "image/svg+xml" }));
        const a = document.createElement("a");
        a.href = url; a.download = "booking-qr.svg"; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    if (!links) return error ? <p className="text-sm text-rose-600">{error}</p> : null;

    return (
        <div className="grid gap-4 md:grid-cols-2">
            <section className="ui-card space-y-3 p-5">
                <h2 className="text-sm font-semibold text-slate-900">{t("links.bookingTitle")}</h2>
                {!links.bookingEnabled ? <p className="text-sm text-slate-500">{t("links.bookingOff")}</p>
                    : links.bookingUrl && (
                        <>
                            <p className="ui-hint">{t("links.bookingHint")}</p>
                            <CopyField value={links.bookingUrl} />
                            {links.bookingQrSvg && (
                                <div className="flex items-end gap-3">
                                    {/* Server-made SVG from our own backend (qrcode library), not user input. */}
                                    <div className="h-36 w-36 rounded-xl border border-slate-200 bg-white p-2 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: links.bookingQrSvg }} />
                                    <button type="button" className="ui-btn-soft ui-btn-sm" onClick={downloadQr}><Download className="h-4 w-4" /> {t("links.downloadQr")}</button>
                                </div>
                            )}
                        </>
                    )}
            </section>
            <section className="ui-card space-y-3 p-5">
                <h2 className="text-sm font-semibold text-slate-900">{t("links.tvTitle")}</h2>
                <p className="ui-hint">{t("links.tvHint")}</p>
                {links.queueScreenUrl ? <CopyField value={links.queueScreenUrl} /> : <p className="text-sm text-slate-500">{t("links.tvNone")}</p>}
                {canRotate && (
                    <button type="button" className="ui-btn-secondary ui-btn-sm" onClick={rotate} disabled={rotating}>
                        {rotating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} {t(links.queueScreenUrl ? "links.tvRotate" : "links.tvMake")}
                    </button>
                )}
                {error && <p className="text-sm text-rose-600">{error}</p>}
            </section>
        </div>
    );
}
