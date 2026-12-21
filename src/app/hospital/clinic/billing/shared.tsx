"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { Dialog, errMsg } from "../patients/shared";

/** Shapes returned by /api/clinic for bills. Money is always in paise (whole numbers). */
export type InvoiceStatus = "issued" | "partially_paid" | "paid" | "cancelled";
export type PayMode = "cash" | "upi" | "card" | "online" | "other";
export const MODES: PayMode[] = ["cash", "upi", "card", "online", "other"];
/** The three the desk uses all day; the rest sit behind "More". */
export const QUICK_MODES: PayMode[] = ["cash", "upi", "card"];
export const GST_RATES = [0, 5, 12, 18, 28];

export interface Service {
    id: string; name: string; kind: "consultation" | "procedure" | "package" | "other";
    pricePaise: number; gstRate: number; sacCode: string; doctorId: string | null; active: boolean;
}

export interface LineDraft { serviceId?: string | null; description: string; qty: number; unitPaise: number; gstRate: number; sacCode?: string }
export interface InvoiceLine extends LineDraft { grossPaise: number; discountPaise: number; taxablePaise: number; taxPaise: number; amountPaise: number }

export interface InvoiceSummary {
    id: string; invoiceNumber: string; invoiceDate: string; status: InvoiceStatus;
    patientId: string; patientName: string; patientCode: string;
    doctorId: string | null; doctorName: string | null; visitId: string | null; appointmentId: string | null;
    totalPaise: number; paidPaise: number; refundedPaise: number; duePaise: number;
}
export interface PaymentRow { id: string; kind: "payment" | "refund"; mode: PayMode; amountPaise: number; reference: string; reason: string; receivedAt: string }
export interface Invoice extends InvoiceSummary {
    billTo: { name?: string; code?: string; mobile?: string }; lines: InvoiceLine[]; notes: string;
    gstEnabled: boolean; gstin: string; subtotalPaise: number; discountPaise: number; discountPercent: number | null;
    taxablePaise: number; taxPaise: number; taxSummary: { rate: number; taxablePaise: number; taxPaise: number; cgstPaise: number; sgstPaise: number }[];
    cancelledAt: string | null; cancelReason: string; replacesId: string | null; replacedById: string | null;
    payments: PaymentRow[]; canRefund: boolean; sendCount: number;
}

/** 123450 → "₹1,234.50"; whole rupees print without paise. */
export const rs = (paise: number) => {
    const neg = paise < 0; const p = Math.abs(Math.round(paise || 0));
    const whole = Math.floor(p / 100); const frac = p % 100;
    return `${neg ? "-" : ""}₹${whole.toLocaleString("en-IN")}${frac ? `.${String(frac).padStart(2, "0")}` : ""}`;
};
/** Rupees typed by a person ("1,200.5") → paise, or NaN. */
export const toPaise = (typed: string | number) => {
    const s = String(typed ?? "").replace(/[,₹\s]/g, "");
    if (!/^\d+(\.\d{0,2})?$/.test(s)) return NaN;
    return Math.round(Number(s) * 100);
};
/** Paise → what goes in an input ("1200" or "1200.50"). */
export const paiseInput = (p: number) => (p % 100 ? (p / 100).toFixed(2) : String(p / 100));

export const STATUS_STYLE: Record<InvoiceStatus, string> = {
    issued: "bg-rose-50 text-rose-700",
    partially_paid: "bg-amber-50 text-amber-800",
    paid: "bg-emerald-50 text-emerald-700",
    cancelled: "bg-slate-100 text-slate-500 line-through",
};

/**
 * The same math as the server (billingRules.computeInvoice), for the live total
 * while typing. The server recalculates and its numbers are the ones saved.
 */
export const computeTotals = (lines: LineDraft[], discountPaise: number) => {
    const gross = lines.map((l) => l.qty * l.unitPaise);
    const sub = gross.reduce((a, b) => a + b, 0);
    const disc = Math.min(Math.max(0, discountPaise || 0), sub);
    const exact = gross.map((g) => (sub ? (disc * g) / sub : 0));
    const parts = exact.map(Math.floor);
    let left = disc - parts.reduce((a, b) => a + b, 0);
    const order = gross.map((_, i) => i).sort((a, b) => (exact[b] - parts[b]) - (exact[a] - parts[a]) || gross[b] - gross[a]);
    for (const i of order) { if (!left) break; if (parts[i] < gross[i]) { parts[i]++; left--; } }
    let tax = 0;
    const byRate = new Map<number, number>();
    lines.forEach((l, i) => {
        const x = Math.round(((gross[i] - parts[i]) * l.gstRate) / 100);
        tax += x;
        if (l.gstRate) byRate.set(l.gstRate, (byRate.get(l.gstRate) || 0) + x);
    });
    return { subtotalPaise: sub, discountPaise: disc, taxPaise: tax, totalPaise: sub - disc + tax, byRate: Array.from(byRate.entries()).sort((a, b) => a[0] - b[0]) };
};

/** Opens the bill PDF in a new tab (opened inside the click so pop-up blockers allow it). */
export const openInvoicePdf = async (id: string, onError: (m: string) => void) => {
    const w = window.open("", "_blank");
    try {
        const r = await api.get(`/clinic/invoices/${id}/pdf`, { responseType: "blob" });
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

/** Cash / UPI / Card chips (one click), with the rare modes behind "More". */
export function ModePicker({ value, onChange }: { value: PayMode; onChange: (m: PayMode) => void }) {
    const [more, setMore] = useState(!QUICK_MODES.includes(value));
    const list = more ? MODES : QUICK_MODES;
    return (
        <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t("bill.mode")}>
            {list.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={value === m} onClick={() => onChange(m)}
                    className={`ui-btn ui-btn-sm ${value === m ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>
                    {t(`bill.mode.${m}`)}
                </button>
            ))}
            {!more && <button type="button" className="text-xs text-slate-500 underline" onClick={() => setMore(true)}>{t("bill.moreModes")}</button>}
        </div>
    );
}

/** The clinic's UPI QR for what is due (free: straight to the clinic's bank). */
export function UpiQr({ invoiceId, amountPaise }: { invoiceId: string; amountPaise: number }) {
    const [d, setD] = useState<{ qr: string; vpa: string } | null>(null);
    const [error, setError] = useState("");
    useEffect(() => {
        let live = true;
        api.get(`/clinic/invoices/${invoiceId}/pay`).then((r) => { if (live) setD(r.data); }).catch((e) => { if (live) setError(errMsg(e)); });
        return () => { live = false; };
    }, [invoiceId, amountPaise]);
    if (error) return <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{error}</p>;
    if (!d) return <div className="flex h-40 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>;
    return (
        <div className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={d.qr} alt={t("bill.qrAlt")} className="h-44 w-44" />
            <p className="text-xs text-slate-500">{t("bill.qrHint", { vpa: d.vpa })}</p>
        </div>
    );
}

/** Take a payment against what is due. UPI shows the QR on the screen for the patient to scan. */
export function PaymentDialog({ inv, onClose, onDone, initialMode = "cash", initialPaise }: {
    inv: Pick<Invoice, "id" | "invoiceNumber" | "duePaise">; onClose: () => void; onDone: (inv: Invoice) => void; initialMode?: PayMode; initialPaise?: number;
}) {
    const [mode, setMode] = useState<PayMode>(initialMode);
    const [amount, setAmount] = useState(paiseInput(initialPaise && initialPaise > 0 && initialPaise <= inv.duePaise ? initialPaise : inv.duePaise));
    const [ref, setRef] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const amt = toPaise(amount);
    const bad = !(amt > 0) || amt > inv.duePaise;

    const save = async () => {
        if (bad) { setError(amt > inv.duePaise ? t("bill.moreThanDue", { due: rs(inv.duePaise) }) : t("bill.enterAmount")); return; }
        setBusy(true); setError("");
        try {
            const r = await api.post(`/clinic/invoices/${inv.id}/payments`, { mode, amountPaise: amt, reference: ref });
            onDone(r.data);
        } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <Dialog title={t("bill.takePaymentFor", { number: inv.invoiceNumber })} onClose={onClose}>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
                <p className="text-sm text-slate-600">{t("bill.due")} <span className="font-semibold text-slate-900">{rs(inv.duePaise)}</span></p>
                <ModePicker value={mode} onChange={setMode} />
                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block"><span className="ui-label">{t("bill.amount")}</span>
                        <input className="ui-input" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
                    </label>
                    {mode !== "cash" && (
                        <label className="block"><span className="ui-label">{t("bill.reference")}</span>
                            <input className="ui-input" value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} placeholder={t("bill.referenceHint")} />
                        </label>
                    )}
                </div>
                {mode === "upi" && amt > 0 && amt === inv.duePaise && <UpiQr invoiceId={inv.id} amountPaise={amt} />}
                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
                <button type="submit" className="ui-btn-primary w-full justify-center" disabled={busy}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} {t("bill.receive", { amount: amt > 0 ? rs(amt) : "" })}
                </button>
            </form>
        </Dialog>
    );
}

/** Give money back on a live bill (owner / accounts). */
export function RefundDialog({ inv, onClose, onDone }: { inv: Invoice; onClose: () => void; onDone: (inv: Invoice) => void }) {
    const net = inv.paidPaise - inv.refundedPaise;
    const [mode, setMode] = useState<PayMode>(inv.payments.find((p) => p.kind === "payment")?.mode || "cash");
    const [amount, setAmount] = useState(paiseInput(net));
    const [ref, setRef] = useState("");
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const amt = toPaise(amount);

    const save = async () => {
        if (!(amt > 0) || amt > net) { setError(t("bill.refundMax", { max: rs(net) })); return; }
        if (reason.trim().length < 3) { setError(t("bill.reasonNeeded")); return; }
        setBusy(true); setError("");
        try {
            const r = await api.post(`/clinic/invoices/${inv.id}/refunds`, { mode, amountPaise: amt, reference: ref, reason });
            onDone(r.data);
        } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <Dialog title={t("bill.refundFor", { number: inv.invoiceNumber })} onClose={onClose}>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
                <p className="text-sm text-slate-600">{t("bill.paidSoFar")} <span className="font-semibold text-slate-900">{rs(net)}</span></p>
                <ModePicker value={mode} onChange={setMode} />
                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block"><span className="ui-label">{t("bill.amount")}</span>
                        <input className="ui-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                    </label>
                    <label className="block"><span className="ui-label">{t("bill.reference")}</span>
                        <input className="ui-input" value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} />
                    </label>
                </div>
                <label className="block"><span className="ui-label">{t("bill.reason")}</span>
                    <input className="ui-input" autoFocus value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder={t("bill.refundReasonHint")} />
                </label>
                <p className="ui-hint">{t("bill.refundHint")}</p>
                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
                <button type="submit" className="ui-btn-danger w-full justify-center" disabled={busy}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} {t("bill.refundBtn", { amount: amt > 0 ? rs(amt) : "" })}
                </button>
            </form>
        </Dialog>
    );
}

/** Cancel a bill (never deleted). Money paid on it is returned in the same step. */
export function CancelDialog({ inv, onClose, onDone }: { inv: Invoice; onClose: () => void; onDone: (inv: Invoice, rebill: boolean) => void }) {
    const net = inv.paidPaise - inv.refundedPaise;
    const [reason, setReason] = useState("");
    const [mode, setMode] = useState<PayMode>(inv.payments.find((p) => p.kind === "payment")?.mode || "cash");
    const [ref, setRef] = useState("");
    const [busy, setBusy] = useState<"" | "cancel" | "rebill">("");
    const [error, setError] = useState("");

    const save = async (rebill: boolean) => {
        if (reason.trim().length < 3) { setError(t("bill.reasonNeeded")); return; }
        setBusy(rebill ? "rebill" : "cancel"); setError("");
        try {
            const r = await api.post(`/clinic/invoices/${inv.id}/cancel`, { reason, ...(net > 0 ? { refundMode: mode, refundReference: ref } : {}) });
            onDone(r.data, rebill);
        } catch (e) { setError(errMsg(e)); } finally { setBusy(""); }
    };

    return (
        <Dialog title={t("bill.cancelTitle", { number: inv.invoiceNumber })} onClose={onClose}>
            <div className="space-y-3">
                <label className="block"><span className="ui-label">{t("bill.reason")}</span>
                    <input className="ui-input" autoFocus value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder={t("bill.cancelReasonHint")} />
                </label>
                {net > 0 && (
                    <div className="space-y-2 rounded-xl bg-amber-50 p-3">
                        <p className="text-sm text-amber-900">{t("bill.cancelRefund", { amount: rs(net) })}</p>
                        <ModePicker value={mode} onChange={setMode} />
                        {mode !== "cash" && <input className="ui-input" value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} placeholder={t("bill.reference")} />}
                    </div>
                )}
                <p className="ui-hint">{t("bill.cancelHint")}</p>
                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                    <button type="button" className="ui-btn-secondary justify-center" disabled={!!busy} onClick={() => save(false)}>
                        {busy === "cancel" && <Loader2 className="h-4 w-4 animate-spin" />} {t("bill.cancelOnly")}
                    </button>
                    <button type="button" className="ui-btn-danger justify-center" disabled={!!busy} onClick={() => save(true)}>
                        {busy === "rebill" && <Loader2 className="h-4 w-4 animate-spin" />} {t("bill.cancelRebill")}
                    </button>
                </div>
            </div>
        </Dialog>
    );
}

