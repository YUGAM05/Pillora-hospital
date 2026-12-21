"use client";

import { useState } from "react";
import { Check, Copy, Loader2, MessageCircle, MessageSquareText, Send } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { Dialog, errMsg } from "../patients/shared";

/** Shapes returned by /api/clinic for prescriptions. */
export type RxTiming = "after_food" | "before_food" | "with_food" | "empty_stomach" | "bedtime" | "any";
export const TIMINGS: RxTiming[] = ["after_food", "before_food", "with_food", "empty_stomach", "bedtime", "any"];
export const FREQUENCY_PRESETS = ["1-0-1", "1-0-0", "0-0-1", "1-1-1", "0-1-0", "1-1-0", "0-1-1", "1-1-1-1", "SOS"];
export const DURATION_PRESETS = ["3 days", "5 days", "7 days", "10 days", "15 days", "1 month"];

export interface RxItem { medicineName: string; dose: string; frequency: string; duration: string; timing: RxTiming; notes: string }
export type RxStatus = "draft" | "final" | "superseded";

export interface Rx {
    id: string; visitId: string; patientId: string; doctorId: string | null; doctorName: string | null;
    rxNumber: string | null; version: number; status: RxStatus;
    supersedesId: string | null; supersededById: string | null;
    finalizedAt: string | null; lastSentAt: string | null; sendCount: number; createdAt: string; updatedAt: string;
    items?: RxItem[]; investigations?: string[]; notes?: string; allergyWarnings?: string[];
    canEdit?: boolean; canRevise?: boolean;
}

export const emptyItem = (): RxItem => ({ medicineName: "", dose: "", frequency: "", duration: "", timing: "after_food", notes: "" });

/** Same plain-text rule as the server: a whole word shared with the allergy note. */
const FORM_WORDS = new Set(["tab", "tabs", "tablet", "tablets", "cap", "caps", "capsule", "capsules", "syp", "syrup", "inj", "injection",
    "drops", "drop", "cream", "gel", "ointment", "oint", "spray", "sachet", "powder", "solution", "suspension", "and", "with", "plus",
    "forte", "mg", "mcg", "ml", "kid", "kids", "adult", "allergy", "allergic", "none", "nil", "known"]);
const words = (s: string) => (String(s || "").toLowerCase().match(/[a-z][a-z0-9]{2,}/g) || []).filter((w) => !FORM_WORDS.has(w));
export const allergyHits = (names: string[], allergyText: string) => {
    const a = new Set(words(allergyText));
    if (!a.size) return [];
    return Array.from(new Set(names.filter((n) => words(n).some((w) => a.has(w)))));
};

/** Opens a PDF from the API in a new tab (the tab is opened first so pop-up blockers allow it). */
export const openRxPdf = async (rxId: string, onError: (m: string) => void) => {
    const w = window.open("", "_blank");
    try {
        const r = await api.get(`/clinic/prescriptions/${rxId}/pdf`, { responseType: "blob" });
        const url = URL.createObjectURL(r.data);
        if (w) w.location.href = url; else window.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e: any) {
        w?.close();
        let msg = t("clinic.loadFailed");
        try { msg = JSON.parse(await e?.response?.data?.text?.())?.message || msg; } catch { /* keep generic */ }
        onError(msg);
    }
};

export const rxLabel = (rx: Pick<Rx, "rxNumber" | "version">) => `${rx.rxNumber || t("rx.draft")}${rx.version > 1 ? ` · v${rx.version}` : ""}`;

export const STATUS_STYLE: Record<RxStatus, string> = {
    draft: "border-amber-200 bg-amber-50 text-amber-800",
    final: "border-emerald-200 bg-emerald-50 text-emerald-700",
    superseded: "border-slate-200 bg-slate-50 text-slate-500",
};

/** Send a final prescription to the patient. */
export function SendRxDialog({ rx, onClose, onSent }: { rx: Pick<Rx, "id" | "rxNumber" | "version">; onClose: () => void; onSent?: () => void }) {
    return <SendLinkDialog title={t("rx.send.title", { number: rxLabel(rx) })} endpoint={`/clinic/prescriptions/${rx.id}/send`} onClose={onClose} onSent={onSent} />;
}

/**
 * Send a patient link (prescription or bill). "Open WhatsApp" uses the desk's own
 * WhatsApp (free); the server options send from Pillora and need messages consent.
 */
export function SendLinkDialog({ title, endpoint, onClose, onSent }: { title: string; endpoint: string; onClose: () => void; onSent?: () => void }) {
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [done, setDone] = useState<{ via: string; url: string; text: string } | null>(null);
    const [copied, setCopied] = useState(false);

    const send = async (via: "link" | "whatsapp" | "sms", opts: { openWhatsapp?: boolean; then?: (d: any) => void } = {}) => {
        setBusy(via); setError("");
        // For "Open WhatsApp", open the tab now (inside the click) so the browser allows it.
        const w = opts.openWhatsapp ? window.open("", "_blank") : null;
        try {
            const r = await api.post(endpoint, { via });
            setDone({ via, url: r.data.url, text: r.data.text });
            if (w) { if (r.data.whatsappUrl) w.location.href = r.data.whatsappUrl; else { w.close(); setError(t("rx.send.noMobile")); } }
            opts.then?.(r.data);
            onSent?.();
        } catch (e) { w?.close(); setError(errMsg(e)); } finally { setBusy(""); }
    };

    const copy = async (text: string) => {
        try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError(t("rx.send.copyFailed")); }
    };

    return (
        <Dialog title={title} onClose={onClose}>
            <div className="space-y-3">
                <button type="button" className="ui-btn-primary w-full justify-center" disabled={!!busy} onClick={() => send("link", { openWhatsapp: true })}>
                    {busy === "link" ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />} {t("rx.send.openWhatsapp")}
                </button>
                <p className="text-xs text-slate-500">{t("rx.send.openWhatsappHint")}</p>
                <div className="grid gap-2 sm:grid-cols-3">
                    <button type="button" className="ui-btn-secondary justify-center" disabled={!!busy} onClick={() => send("link", { then: (d) => copy(d.url) })}>
                        {busy === "link" ? <Loader2 className="h-4 w-4 animate-spin" /> : copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? t("rx.send.copied") : t("rx.send.copyLink")}
                    </button>
                    <button type="button" className="ui-btn-secondary justify-center" disabled={!!busy} onClick={() => send("whatsapp")}>
                        {busy === "whatsapp" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {t("rx.send.serverWhatsapp")}
                    </button>
                    <button type="button" className="ui-btn-secondary justify-center" disabled={!!busy} onClick={() => send("sms")}>
                        {busy === "sms" ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquareText className="h-4 w-4" />} {t("rx.send.sms")}
                    </button>
                </div>
                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
                {done && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                        <p className="flex items-center gap-1.5 font-medium"><Check className="h-4 w-4" /> {done.via === "link" ? t("rx.send.linkReady") : t("rx.send.sent")}</p>
                        <p className="mt-1 break-all text-xs">{done.url}</p>
                    </div>
                )}
            </div>
        </Dialog>
    );
}
