"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Ban, IndianRupee, Loader2, Printer, RotateCcw, Send } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan } from "../../ClinicContext";
import { errMsg, fmtDateTime } from "../../patients/shared";
import { SendLinkDialog } from "../../rx/shared";
import { CancelDialog, Invoice, PayMode, PaymentDialog, RefundDialog, STATUS_STYLE, openInvoicePdf, rs } from "../shared";

type Open = null | "pay" | "refund" | "cancel" | "send";

function BillView() {
    const { id } = useParams<{ id: string }>();
    const sp = useSearchParams();
    const router = useRouter();
    const can = useCan();
    const [inv, setInv] = useState<Invoice | null>(null);
    const [error, setError] = useState("");
    const [open, setOpen] = useState<Open>(null);
    const [payStart, setPayStart] = useState<{ mode: PayMode; paise?: number }>({ mode: "cash" });

    const load = useCallback(async () => {
        try { setInv((await api.get(`/clinic/invoices/${id}`)).data); } catch (e) { setError(errMsg(e)); }
    }, [id]);
    useEffect(() => { load(); }, [load]);

    // Arriving from "Save & show UPI QR": open the payment with the QR.
    useEffect(() => {
        if (!inv || sp.get("pay") !== "upi") return;
        if (inv.duePaise > 0 && inv.status !== "cancelled") { setPayStart({ mode: "upi", paise: Number(sp.get("amount")) || undefined }); setOpen("pay"); }
        router.replace(`/hospital/clinic/billing/${id}`);
    }, [inv, sp, router, id]);

    const done = (next: Invoice) => { setInv(next); setOpen(null); };

    if (error && !inv) return <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</p>;
    if (!inv) return <div className="ui-card flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>;

    const live = inv.status !== "cancelled";
    const net = inv.paidPaise - inv.refundedPaise;

    return (
        <div className="mx-auto max-w-4xl space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <Link href="/hospital/clinic/billing" className="ui-btn-soft ui-btn-sm" aria-label={t("common.back")}><ArrowLeft className="h-4 w-4" /></Link>
                <div className="mr-auto">
                    <h1 className="ui-title flex flex-wrap items-center gap-2">{inv.invoiceNumber} <span className={`ui-badge ${STATUS_STYLE[inv.status]}`}>{t(`bill.status.${inv.status}`)}</span></h1>
                    <p className="ui-subtitle">{fmtDateTime(inv.invoiceDate)}{inv.doctorName ? ` · Dr. ${inv.doctorName}` : ""}</p>
                </div>
                <button type="button" className="ui-btn-secondary" onClick={() => openInvoicePdf(inv.id, setError)}><Printer className="h-4 w-4" /> {t("bill.print")}</button>
                {live && <button type="button" className="ui-btn-secondary" onClick={() => setOpen("send")}><Send className="h-4 w-4" /> {t("bill.send")}</button>}
                {live && inv.duePaise > 0 && (
                    <button type="button" className="ui-btn-primary" onClick={() => { setPayStart({ mode: "cash" }); setOpen("pay"); }}><IndianRupee className="h-4 w-4" /> {t("bill.takePayment")}</button>
                )}
            </div>

            {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</p>}

            {!live && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                    <p><span className="font-medium">{t("bill.cancelledOn", { date: fmtDateTime(inv.cancelledAt) })}</span> {inv.cancelReason}</p>
                    {inv.replacedById
                        ? <Link href={`/hospital/clinic/billing/${inv.replacedById}`} className="text-blue-700 underline">{t("bill.seeNewBill")}</Link>
                        : <Link href={`/hospital/clinic/billing/new?replacesId=${inv.id}`} className="text-blue-700 underline">{t("bill.rebill")}</Link>}
                </div>
            )}
            {inv.replacesId && <p className="text-sm text-slate-500">{t("bill.replaces")} <Link href={`/hospital/clinic/billing/${inv.replacesId}`} className="text-blue-700 underline">{t("bill.cancelledBill")}</Link></p>}

            <section className="ui-card overflow-hidden">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3 text-sm">
                    <span className="text-slate-500">{t("bill.billTo")}</span>
                    {can("patientDemographics")
                        ? <Link href={`/hospital/clinic/patients/${inv.patientId}`} className="font-semibold text-slate-900 hover:underline">{inv.billTo.name}</Link>
                        : <span className="font-semibold text-slate-900">{inv.billTo.name}</span>}
                    <span className="text-xs text-slate-500">{inv.billTo.code}{inv.billTo.mobile ? ` · ${inv.billTo.mobile}` : ""}</span>
                    {inv.gstEnabled && <span className="ml-auto text-xs text-slate-500">GSTIN {inv.gstin}</span>}
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[30rem] text-sm">
                        <thead><tr>
                            <th className="ui-th text-left">{t("bill.item")}</th>
                            <th className="ui-th text-right">{t("bill.qty")}</th>
                            <th className="ui-th text-right">{t("bill.price")}</th>
                            {inv.gstEnabled && <th className="ui-th text-right">GST</th>}
                            <th className="ui-th text-right">{t("bill.amount")}</th>
                        </tr></thead>
                        <tbody>
                            {inv.lines.map((l, i) => (
                                <tr key={i} className="border-t border-slate-100">
                                    <td className="ui-td">{l.description}{l.sacCode ? <span className="ml-1 text-xs text-slate-400">SAC {l.sacCode}</span> : null}</td>
                                    <td className="ui-td text-right">{l.qty}</td>
                                    <td className="ui-td text-right">{rs(l.unitPaise)}</td>
                                    {inv.gstEnabled && <td className="ui-td text-right">{l.gstRate ? `${l.gstRate}%` : "–"}</td>}
                                    <td className="ui-td text-right font-medium">{rs(l.grossPaise)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <dl className="ml-auto max-w-xs space-y-1 border-t border-slate-100 px-4 py-3 text-sm">
                    <div className="flex justify-between"><dt className="text-slate-500">{t("bill.subtotal")}</dt><dd>{rs(inv.subtotalPaise)}</dd></div>
                    {inv.discountPaise > 0 && <div className="flex justify-between"><dt className="text-slate-500">{t("bill.discount")}{inv.discountPercent ? ` (${inv.discountPercent}%)` : ""}</dt><dd>-{rs(inv.discountPaise)}</dd></div>}
                    {inv.taxSummary.map((x) => (
                        <div key={x.rate} className="text-slate-500">
                            <div className="flex justify-between"><dt>CGST {x.rate / 2}%</dt><dd>{rs(x.cgstPaise)}</dd></div>
                            <div className="flex justify-between"><dt>SGST {x.rate / 2}%</dt><dd>{rs(x.sgstPaise)}</dd></div>
                        </div>
                    ))}
                    <div className="flex justify-between text-base font-semibold text-slate-900"><dt>{t("bill.total")}</dt><dd>{rs(inv.totalPaise)}</dd></div>
                    <div className="flex justify-between text-emerald-700"><dt>{t("bill.paid")}</dt><dd>{rs(inv.paidPaise)}</dd></div>
                    {inv.refundedPaise > 0 && <div className="flex justify-between text-slate-500"><dt>{t("bill.refunded")}</dt><dd>-{rs(inv.refundedPaise)}</dd></div>}
                    {live && <div className={`flex justify-between font-semibold ${inv.duePaise > 0 ? "text-rose-700" : "text-slate-900"}`}><dt>{t("bill.due")}</dt><dd>{rs(inv.duePaise)}</dd></div>}
                </dl>
                {inv.notes && <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600">{inv.notes}</p>}
            </section>

            <section className="ui-card overflow-hidden">
                <h2 className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-900">{t("bill.payments")}</h2>
                {inv.payments.length === 0 ? <p className="ui-empty">{t("bill.noPayments")}</p> : (
                    <ul className="divide-y divide-slate-100">
                        {inv.payments.map((p) => (
                            <li key={p.id} className="flex flex-wrap items-center gap-x-3 px-4 py-2.5 text-sm">
                                <span className="mr-auto">
                                    <span className="font-medium text-slate-900">{p.kind === "refund" ? t("bill.refund") : t(`bill.mode.${p.mode}`)}</span>
                                    {p.kind === "refund" && <span className="text-slate-500"> · {t(`bill.mode.${p.mode}`)}</span>}
                                    {p.reference && <span className="text-xs text-slate-500"> · {p.reference}</span>}
                                    {p.reason && <span className="block text-xs text-slate-500">{p.reason}</span>}
                                </span>
                                <span className="text-xs text-slate-500">{fmtDateTime(p.receivedAt)}</span>
                                <span className={`w-24 text-right font-medium ${p.kind === "refund" ? "text-rose-600" : "text-emerald-700"}`}>{p.kind === "refund" ? "-" : ""}{rs(p.amountPaise)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {live && inv.canRefund && (
                <div className="flex flex-wrap gap-2">
                    {net > 0 && <button type="button" className="ui-btn-soft" onClick={() => setOpen("refund")}><RotateCcw className="h-4 w-4" /> {t("bill.refund")}</button>}
                    <button type="button" className="ui-btn-soft text-rose-600" onClick={() => setOpen("cancel")}><Ban className="h-4 w-4" /> {t("bill.cancel")}</button>
                </div>
            )}

            {open === "pay" && <PaymentDialog inv={inv} initialMode={payStart.mode} initialPaise={payStart.paise} onClose={() => setOpen(null)} onDone={done} />}
            {open === "refund" && <RefundDialog inv={inv} onClose={() => setOpen(null)} onDone={done} />}
            {open === "cancel" && <CancelDialog inv={inv} onClose={() => setOpen(null)} onDone={(next, rebill) => {
                if (rebill) router.push(`/hospital/clinic/billing/new?replacesId=${next.id}`); else done(next);
            }} />}
            {open === "send" && <SendLinkDialog title={t("bill.sendTitle", { number: inv.invoiceNumber })} endpoint={`/clinic/invoices/${inv.id}/send`} onClose={() => setOpen(null)} onSent={load} />}
        </div>
    );
}

export default function BillPage() {
    return <Suspense fallback={null}><BillView /></Suspense>;
}
