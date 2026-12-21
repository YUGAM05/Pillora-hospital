"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Loader2, Plus, Trash2, X } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useClinic } from "../../ClinicContext";
import { DoctorOption, PatientSummary, errMsg } from "../../patients/shared";
import { PatientPicker, prefillFrom } from "../../queue/shared";
import RegisterDialog from "../../patients/RegisterDialog";
import { GST_RATES, LineDraft, ModePicker, PayMode, Service, computeTotals, paiseInput, rs, toPaise } from "../shared";

interface Row extends LineDraft { key: number; price: string }
interface Existing { id: string; invoiceNumber: string; status: string; totalPaise: number; duePaise: number }
interface Who { id: string; name: string; code: string }

let keySeq = 0;
const rowOf = (l: Partial<LineDraft>): Row => ({
    key: ++keySeq, serviceId: l.serviceId || null, description: l.description || "", qty: l.qty || 1,
    unitPaise: l.unitPaise || 0, price: l.unitPaise ? paiseInput(l.unitPaise) : "", gstRate: l.gstRate || 0, sacCode: l.sacCode || "",
});

function NewBill() {
    const router = useRouter();
    const sp = useSearchParams();
    const me = useClinic();
    const gst = !!me.settings?.gstEnabled;
    const appointmentQ = sp.get("appointmentId") || ""; const visitQ = sp.get("visitId") || "";
    const patientQ = sp.get("patientId") || ""; const replacesQ = sp.get("replacesId") || "";

    const [loading, setLoading] = useState(!!(appointmentQ || visitQ || patientQ || replacesQ));
    const [patient, setPatient] = useState<Who | null>(null);
    const [registering, setRegistering] = useState<string | null>(null);
    const [doctors, setDoctors] = useState<DoctorOption[]>([]);
    const [services, setServices] = useState<Service[]>([]);
    const [doctorId, setDoctorId] = useState("");
    const [link, setLink] = useState<{ visitId: string | null; appointmentId: string | null }>({ visitId: null, appointmentId: null });
    const [replacesId, setReplacesId] = useState<string | null>(null);
    const [existing, setExisting] = useState<Existing[]>([]);
    const [billAgain, setBillAgain] = useState(false);
    const [rows, setRows] = useState<Row[]>([]);
    const [discMode, setDiscMode] = useState<"rs" | "pct">("rs");
    const [disc, setDisc] = useState("");
    const [notes, setNotes] = useState("");
    const [showNotes, setShowNotes] = useState(false);
    const [mode, setMode] = useState<PayMode>("cash");
    const [payAmount, setPayAmount] = useState<string | null>(null); // null = the whole total
    const [ref, setRef] = useState("");
    const [busy, setBusy] = useState<"" | "pay" | "unpaid">("");
    const [error, setError] = useState("");
    const focusKey = useRef<number | null>(null);

    useEffect(() => {
        api.get("/clinic/doctors").then((r) => setDoctors(r.data.items || [])).catch(() => {});
        api.get("/clinic/services").then((r) => setServices(r.data.items || [])).catch(() => {});
    }, []);

    const applyPrefill = useCallback((d: any) => {
        setPatient({ id: String(d.patient.id), name: d.patient.name, code: d.patient.code });
        setDoctorId(d.doctorId ? String(d.doctorId) : "");
        setLink({ visitId: d.visitId ? String(d.visitId) : null, appointmentId: d.appointmentId ? String(d.appointmentId) : null });
        setExisting((d.existing || []).filter((e: Existing) => e.status !== "cancelled"));
        setRows((d.lines || []).map(rowOf));
    }, []);

    // Start from a booking / visit / patient, or from a cancelled bill being billed again.
    useEffect(() => {
        if (!(appointmentQ || visitQ || patientQ || replacesQ)) return;
        (async () => {
            try {
                if (replacesQ) {
                    const r = await api.get(`/clinic/invoices/${replacesQ}`);
                    const inv = r.data;
                    setReplacesId(inv.id);
                    setPatient({ id: String(inv.patientId), name: inv.patientName, code: inv.patientCode });
                    setDoctorId(inv.doctorId ? String(inv.doctorId) : "");
                    setLink({ visitId: inv.visitId, appointmentId: inv.appointmentId });
                    setRows(inv.lines.map((l: LineDraft) => rowOf(l)));
                    if (inv.discountPercent) { setDiscMode("pct"); setDisc(String(inv.discountPercent)); }
                    else if (inv.discountPaise) setDisc(paiseInput(inv.discountPaise));
                    setNotes(inv.notes || ""); setShowNotes(!!inv.notes);
                } else {
                    const params = appointmentQ ? { appointmentId: appointmentQ } : visitQ ? { visitId: visitQ } : { patientId: patientQ };
                    applyPrefill((await api.get("/clinic/billing/prefill", { params })).data);
                }
            } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
        })();
    }, [appointmentQ, visitQ, patientQ, replacesQ, applyPrefill]);

    const pickPatient = async (p: PatientSummary) => {
        setPatient({ id: p.id, name: p.name, code: p.code });
        try { applyPrefill((await api.get("/clinic/billing/prefill", { params: { patientId: p.id } })).data); } catch { /* the bill can still be made */ }
    };

    // Moving the cursor to a newly added custom line.
    useEffect(() => {
        if (focusKey.current == null) return;
        document.getElementById(`desc-${focusKey.current}`)?.focus();
        focusKey.current = null;
    }, [rows]);

    const addService = (s: Service) => {
        setRows((list) => {
            const same = list.find((r) => r.serviceId === s.id);
            if (same) return list.map((r) => (r === same ? { ...r, qty: Math.min(999, r.qty + 1) } : r));
            return [...list.filter((r) => r.description || r.unitPaise), rowOf({ serviceId: s.id, description: s.name, qty: 1, unitPaise: s.pricePaise, gstRate: gst ? s.gstRate : 0, sacCode: s.sacCode })];
        });
    };
    const addCustom = () => { const r = rowOf({}); focusKey.current = r.key; setRows((list) => [...list, r]); };
    const patch = (key: number, p: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...p } : r)));

    const used = rows.filter((r) => r.description.trim() || r.unitPaise > 0);
    const badPrice = used.some((r) => Number.isNaN(toPaise(r.price || "0")));
    const subtotal = used.reduce((a, r) => a + r.qty * r.unitPaise, 0);
    const discPaise = discMode === "pct"
        ? Math.round((subtotal * Math.min(100, Math.max(0, Number(disc) || 0))) / 100)
        : (Number.isNaN(toPaise(disc || "0")) ? 0 : toPaise(disc || "0"));
    const totals = computeTotals(used, discPaise);
    const payPaise = payAmount === null ? totals.totalPaise : toPaise(payAmount);
    // UPI without a reference: save first, then show the QR for the patient to scan, then confirm.
    const qrFirst = mode === "upi" && !ref.trim();

    const save = async (withPayment: boolean) => {
        setError("");
        if (!patient) { setError(t("bill.pickPatient")); return; }
        if (!used.length) { setError(t("bill.addItem")); return; }
        if (badPrice) { setError(t("bill.checkPrices")); return; }
        if (used.some((r) => !r.description.trim())) { setError(t("bill.describeItems")); return; }
        if (discPaise > subtotal) { setError(t("bill.discountTooBig")); return; }
        if (existing.length && !billAgain && !replacesId) { setError(t("bill.alreadyBilledTick")); return; }
        if (withPayment && totals.totalPaise > 0 && (!(payPaise > 0) || payPaise > totals.totalPaise)) { setError(t("bill.moreThanDue", { due: rs(totals.totalPaise) })); return; }
        setBusy(withPayment ? "pay" : "unpaid");
        try {
            const r = await api.post("/clinic/invoices", {
                patientId: patient.id, doctorId: doctorId || null, visitId: link.visitId, appointmentId: link.appointmentId,
                replacesId, allowDuplicate: billAgain,
                lines: used.map((l) => ({ serviceId: l.serviceId, description: l.description, qty: l.qty, unitPaise: l.unitPaise, gstRate: gst ? l.gstRate : 0, sacCode: l.sacCode })),
                ...(discMode === "pct" ? { discountPercent: Number(disc) || 0 } : { discountPaise: discPaise }),
                notes,
                payment: withPayment && payPaise > 0 && !qrFirst ? { mode, amountPaise: payPaise, reference: ref } : null,
            });
            const showQr = withPayment && qrFirst && r.data.duePaise > 0;
            router.replace(`/hospital/clinic/billing/${r.data.id}${showQr ? `?pay=upi&amount=${payPaise}` : ""}`);
        } catch (e: any) {
            const d = e?.response?.data;
            if (d?.code === "ALREADY_BILLED") setExisting([{ id: d.invoiceId, invoiceNumber: d.invoiceNumber, status: "issued", totalPaise: 0, duePaise: 0 }]);
            setError(errMsg(e)); setBusy("");
        }
    };

    // Ctrl/Cmd + Enter = save and take the payment.
    const saveRef = useRef(save); saveRef.current = save;
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); saveRef.current(true); } };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    if (registering !== null) {
        return <RegisterDialog prefill={prefillFrom(registering)} onClose={() => setRegistering(null)} onCreated={(p) => { setRegistering(null); pickPatient(p); }} />;
    }
    if (loading) return <div className="ui-card flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>;

    const docServices = services.filter((s) => !s.doctorId || !doctorId || s.doctorId === doctorId);

    return (
        <div className="mx-auto max-w-4xl space-y-4">
            <div className="flex items-center gap-3">
                <Link href="/hospital/clinic/billing" className="ui-btn-soft ui-btn-sm" aria-label={t("common.back")}><ArrowLeft className="h-4 w-4" /></Link>
                <h1 className="ui-title">{replacesId ? t("bill.rebillTitle") : t("bill.new")}</h1>
            </div>

            <section className="ui-card space-y-3 p-4">
                {patient ? (
                    <div className="flex flex-wrap items-center gap-3">
                        <p className="mr-auto text-sm"><span className="text-slate-500">{t("bill.billTo")}</span> <span className="font-semibold text-slate-900">{patient.name}</span> <span className="text-xs text-slate-500">{patient.code}</span></p>
                        {!link.visitId && !link.appointmentId && !replacesId && (
                            <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => { setPatient(null); setExisting([]); }}><X className="h-3.5 w-3.5" /> {t("bill.changePatient")}</button>
                        )}
                        <select className="ui-input w-52" value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label={t("queue.doctor")}>
                            <option value="">{t("bill.noDoctor")}</option>
                            {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name}</option>)}
                        </select>
                    </div>
                ) : (
                    <PatientPicker onPick={pickPatient} onNew={(typed) => setRegistering(typed)} />
                )}
                {existing.length > 0 && !replacesId && (
                    <div className="flex flex-wrap items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span className="mr-auto">{t("bill.alreadyBilled")} {existing.map((e) => <Link key={e.id} href={`/hospital/clinic/billing/${e.id}`} className="font-medium underline">{e.invoiceNumber}</Link>)}</span>
                        <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={billAgain} onChange={(e) => setBillAgain(e.target.checked)} /> {t("bill.billAgain")}</label>
                    </div>
                )}
            </section>

            {patient && (
                <>
                    <section className="ui-card space-y-3 p-4">
                        {docServices.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                                {docServices.map((s) => (
                                    <button key={s.id} type="button" className="ui-btn ui-btn-sm bg-blue-50 text-blue-800 ring-1 ring-blue-100 hover:bg-blue-100" onClick={() => addService(s)}>
                                        <Plus className="h-3 w-3" /> {s.name} <span className="text-blue-500">{rs(s.pricePaise)}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[34rem] text-sm">
                                <thead>
                                    <tr>
                                        <th className="ui-th text-left">{t("bill.item")}</th>
                                        <th className="ui-th w-20 text-right">{t("bill.qty")}</th>
                                        <th className="ui-th w-28 text-right">{t("bill.price")}</th>
                                        {gst && <th className="ui-th w-24 text-right">GST</th>}
                                        <th className="ui-th w-28 text-right">{t("bill.amount")}</th>
                                        <th className="ui-th w-10" />
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((r) => (
                                        <tr key={r.key} className="border-t border-slate-100">
                                            <td className="py-1.5 pr-2"><input id={`desc-${r.key}`} className="ui-input" value={r.description} maxLength={160} placeholder={t("bill.itemHint")} onChange={(e) => patch(r.key, { description: e.target.value })} /></td>
                                            <td className="py-1.5 pr-2"><input className="ui-input text-right" inputMode="numeric" value={r.qty} onChange={(e) => patch(r.key, { qty: Math.max(1, Math.min(999, parseInt(e.target.value.replace(/\D/g, "") || "1", 10))) })} /></td>
                                            <td className="py-1.5 pr-2"><input className={`ui-input text-right ${Number.isNaN(toPaise(r.price || "0")) ? "ring-2 ring-rose-300" : ""}`} inputMode="decimal" value={r.price}
                                                onChange={(e) => { const p = toPaise(e.target.value || "0"); patch(r.key, { price: e.target.value, unitPaise: Number.isNaN(p) ? r.unitPaise : p }); }}
                                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }} /></td>
                                            {gst && (
                                                <td className="py-1.5 pr-2">
                                                    <select className="ui-input text-right" value={r.gstRate} onChange={(e) => patch(r.key, { gstRate: Number(e.target.value) })}>
                                                        {GST_RATES.map((g) => <option key={g} value={g}>{g}%</option>)}
                                                    </select>
                                                </td>
                                            )}
                                            <td className="py-1.5 pr-2 text-right font-medium text-slate-900">{rs(r.qty * r.unitPaise)}</td>
                                            <td className="py-1.5"><button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setRows((l) => l.filter((x) => x.key !== r.key))} aria-label={t("bill.removeItem")}><Trash2 className="h-3.5 w-3.5" /></button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <button type="button" className="ui-btn-soft ui-btn-sm" onClick={addCustom}><Plus className="h-4 w-4" /> {t("bill.addCustom")}</button>
                    </section>

                    <section className="grid gap-4 md:grid-cols-2">
                        <div className="ui-card space-y-3 p-4">
                            <div className="flex items-center gap-2">
                                <span className="ui-label mb-0 mr-auto">{t("bill.discount")}</span>
                                <div className="ui-segmented">
                                    <button type="button" className={`ui-segment ${discMode === "rs" ? "ui-segment-active" : ""}`} onClick={() => setDiscMode("rs")}>₹</button>
                                    <button type="button" className={`ui-segment ${discMode === "pct" ? "ui-segment-active" : ""}`} onClick={() => setDiscMode("pct")}>%</button>
                                </div>
                                <input className="ui-input w-28 text-right" inputMode="decimal" value={disc} onChange={(e) => setDisc(e.target.value)} placeholder="0" aria-label={t("bill.discount")} />
                            </div>
                            {showNotes ? (
                                <label className="block"><span className="ui-label">{t("bill.notes")}</span>
                                    <textarea className="ui-input" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
                                </label>
                            ) : <button type="button" className="text-xs text-slate-500 underline" onClick={() => setShowNotes(true)}>{t("bill.addNote")}</button>}
                            <dl className="space-y-1 border-t border-slate-100 pt-3 text-sm">
                                <div className="flex justify-between"><dt className="text-slate-500">{t("bill.subtotal")}</dt><dd>{rs(totals.subtotalPaise)}</dd></div>
                                {totals.discountPaise > 0 && <div className="flex justify-between"><dt className="text-slate-500">{t("bill.discount")}</dt><dd>-{rs(totals.discountPaise)}</dd></div>}
                                {totals.byRate.map(([rate, tax]) => (
                                    <div key={rate} className="flex justify-between"><dt className="text-slate-500">{t("bill.gstAt", { rate })}</dt><dd>{rs(tax)}</dd></div>
                                ))}
                                <div className="flex justify-between text-base font-semibold text-slate-900"><dt>{t("bill.total")}</dt><dd>{rs(totals.totalPaise)}</dd></div>
                            </dl>
                        </div>

                        <div className="ui-card space-y-3 p-4">
                            <p className="ui-label mb-0">{t("bill.payNow")}</p>
                            <ModePicker value={mode} onChange={setMode} />
                            <div className="grid gap-2 sm:grid-cols-2">
                                <label className="block"><span className="ui-label">{t("bill.amount")}</span>
                                    <input className="ui-input" inputMode="decimal" value={payAmount ?? paiseInput(totals.totalPaise)} onChange={(e) => setPayAmount(e.target.value)} />
                                </label>
                                {mode !== "cash" && (
                                    <label className="block"><span className="ui-label">{t("bill.reference")}</span>
                                        <input className="ui-input" value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} placeholder={t("bill.referenceHint")} />
                                    </label>
                                )}
                            </div>
                            {qrFirst && <p className="ui-hint">{t("bill.upiAfterSave")}</p>}
                            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
                            <button type="button" className="ui-btn-primary w-full justify-center" disabled={!!busy} onClick={() => save(true)}>
                                {busy === "pay" && <Loader2 className="h-4 w-4 animate-spin" />}
                                {totals.totalPaise <= 0 ? t("bill.saveFree") : qrFirst ? t("bill.saveQr") : t("bill.saveTake", { amount: payPaise > 0 ? rs(payPaise) : "" })}
                                <kbd className="ml-1 text-[10px] text-blue-200">Ctrl+Enter</kbd>
                            </button>
                            {totals.totalPaise > 0 && (
                                <button type="button" className="ui-btn-secondary w-full justify-center" disabled={!!busy} onClick={() => save(false)}>
                                    {busy === "unpaid" && <Loader2 className="h-4 w-4 animate-spin" />} {t("bill.saveUnpaid")}
                                </button>
                            )}
                        </div>
                    </section>
                </>
            )}
            {!patient && error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
        </div>
    );
}

export default function NewBillPage() {
    return <Suspense fallback={null}><NewBill /></Suspense>;
}
