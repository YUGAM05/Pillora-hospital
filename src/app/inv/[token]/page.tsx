"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, Loader2, Smartphone } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";

/** The patient's own bill, opened from the WhatsApp / SMS link. No login. Pays by UPI straight to the clinic. */
const BASE = String(api.defaults.baseURL || "").replace(/\/$/, "");

interface Line { description: string; qty: number; unitPaise: number; discountPaise: number; gstRate: number; taxPaise: number; amountPaise: number }
interface Data {
    clinic: { name: string; tagline?: string; address?: string; phone?: string; gstin?: string };
    doctor: string | null; billTo: { name: string; code: string };
    invoiceNumber: string; date: string; status: "issued" | "partially_paid" | "paid" | "cancelled"; gstEnabled: boolean;
    lines: Line[]; subtotalPaise: number; discountPaise: number; taxPaise: number;
    taxSummary: { rate: number; cgstPaise: number; sgstPaise: number }[];
    totalPaise: number; paidPaise: number; refundedPaise: number; duePaise: number;
    upi: { uri: string; vpa: string; qr: string } | null; expiresAt: string;
}

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
const rs = (paise: number) => {
    const p = Math.abs(Math.round(paise || 0)); const frac = p % 100;
    return `${paise < 0 ? "-" : ""}₹${Math.floor(p / 100).toLocaleString("en-IN")}${frac ? `.${String(frac).padStart(2, "0")}` : ""}`;
};

export default function PatientBill({ params }: { params: { token: string } }) {
    const [d, setD] = useState<Data | null>(null);
    const [state, setState] = useState<"loading" | "ok" | "expired" | "invalid" | "offline">("loading");
    const token = encodeURIComponent(params.token);

    useEffect(() => {
        (async () => {
            try {
                const r = await fetch(`${BASE}/clinic-public/inv/${token}`, { cache: "no-store" });
                if (r.status === 410) { setState("expired"); return; }
                if (!r.ok) { setState(r.status === 404 ? "invalid" : "offline"); return; }
                setD(await r.json()); setState("ok");
            } catch { setState("offline"); }
        })();
    }, [token]);

    return (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-50">
            <main className="mx-auto max-w-2xl space-y-4 p-4 pb-16 sm:p-6">
                {state === "loading" && <Loader2 className="mx-auto mt-24 h-6 w-6 animate-spin text-slate-400" />}
                {state !== "loading" && state !== "ok" && (
                    <div className="mt-24 rounded-2xl bg-white p-6 text-center shadow-sm">
                        <p className="text-base text-slate-700">{t(`rxp.${state}`)}</p>
                    </div>
                )}
                {d && state === "ok" && (
                    <>
                        <header className="rounded-2xl bg-white p-5 shadow-sm">
                            <h1 className="text-xl font-semibold text-slate-900">{d.clinic.name}</h1>
                            {d.clinic.tagline && <p className="text-sm text-slate-500">{d.clinic.tagline}</p>}
                            {(d.clinic.address || d.clinic.phone) && <p className="mt-1 text-xs text-slate-500">{[d.clinic.address, d.clinic.phone].filter(Boolean).join(" · ")}</p>}
                            {d.clinic.gstin && <p className="text-xs text-slate-500">GSTIN {d.clinic.gstin}</p>}
                            <div className="mt-4 grid gap-1 border-t border-slate-100 pt-3 text-sm sm:grid-cols-2">
                                <p><span className="text-slate-500">{t("rxp.patient")}</span> <span className="font-medium text-slate-900">{d.billTo.name}</span> <span className="text-slate-500">{d.billTo.code}</span></p>
                                {d.doctor && <p><span className="text-slate-500">{t("rxp.doctor")}</span> <span className="font-medium text-slate-900">Dr. {d.doctor}</span></p>}
                                <p className="text-slate-500">{d.invoiceNumber} · {fmt(d.date)}</p>
                            </div>
                        </header>

                        {d.status === "cancelled" && <p className="rounded-2xl border border-slate-200 bg-slate-100 p-4 text-sm text-slate-700">{t("invp.cancelled")}</p>}

                        <section className="rounded-2xl bg-white p-4 shadow-sm">
                            <ul className="divide-y divide-slate-100 text-sm">
                                {d.lines.map((l, i) => (
                                    <li key={i} className="flex justify-between gap-3 py-2">
                                        <span className="text-slate-800">{l.description}{l.qty > 1 && <span className="text-slate-500"> × {l.qty}</span>}</span>
                                        <span className="shrink-0 font-medium text-slate-900">{rs(l.qty * l.unitPaise)}</span>
                                    </li>
                                ))}
                            </ul>
                            <dl className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-sm">
                                {(d.discountPaise > 0 || d.taxPaise > 0) && <div className="flex justify-between text-slate-500"><dt>{t("bill.subtotal")}</dt><dd>{rs(d.subtotalPaise)}</dd></div>}
                                {d.discountPaise > 0 && <div className="flex justify-between text-slate-500"><dt>{t("bill.discount")}</dt><dd>-{rs(d.discountPaise)}</dd></div>}
                                {d.taxSummary.map((x) => (
                                    <div key={x.rate} className="flex justify-between text-slate-500"><dt>GST {x.rate}% (CGST + SGST)</dt><dd>{rs(x.cgstPaise + x.sgstPaise)}</dd></div>
                                ))}
                                <div className="flex justify-between text-base font-semibold text-slate-900"><dt>{t("bill.total")}</dt><dd>{rs(d.totalPaise)}</dd></div>
                                {d.paidPaise > 0 && <div className="flex justify-between text-emerald-700"><dt>{t("bill.paid")}</dt><dd>{rs(d.paidPaise)}</dd></div>}
                                {d.refundedPaise > 0 && <div className="flex justify-between text-slate-500"><dt>{t("bill.refunded")}</dt><dd>-{rs(d.refundedPaise)}</dd></div>}
                            </dl>
                        </section>

                        {d.status !== "cancelled" && (d.duePaise > 0 ? (
                            <section className="space-y-3 rounded-2xl bg-white p-4 text-center shadow-sm">
                                <p className="text-sm text-slate-600">{t("bill.due")} <span className="text-lg font-semibold text-rose-700">{rs(d.duePaise)}</span></p>
                                {d.upi ? (
                                    <>
                                        <a href={d.upi.uri} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-base font-medium text-white shadow-sm hover:bg-emerald-700">
                                            <Smartphone className="h-5 w-5" /> {t("invp.payUpi", { amount: rs(d.duePaise) })}
                                        </a>
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={d.upi.qr} alt={t("bill.qrAlt")} className="mx-auto h-48 w-48" />
                                        <p className="text-xs text-slate-500">{t("invp.scanHint", { vpa: d.upi.vpa })}</p>
                                        <p className="text-xs text-slate-400">{t("invp.afterPay")}</p>
                                    </>
                                ) : <p className="text-xs text-slate-500">{t("invp.payAtClinic")}</p>}
                            </section>
                        ) : (
                            <p className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800"><CheckCircle2 className="h-5 w-5" /> {t("invp.paid")}</p>
                        ))}

                        <a href={`${BASE}/clinic-public/inv/${token}/pdf`} target="_blank" rel="noopener noreferrer"
                            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-base font-medium text-white shadow-sm hover:bg-blue-700">
                            <Download className="h-5 w-5" /> {t("invp.download")}
                        </a>
                        <p className="text-center text-xs text-slate-400">{t("rxp.expires", { date: fmt(d.expiresAt) })}</p>
                    </>
                )}
            </main>
        </div>
    );
}
