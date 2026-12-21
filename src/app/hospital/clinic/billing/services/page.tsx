"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Pencil, Plus } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan, useClinic } from "../../ClinicContext";
import { Dialog, DoctorOption, errMsg } from "../../patients/shared";
import { GST_RATES, Service, paiseInput, rs, toPaise } from "../shared";

const KINDS: Service["kind"][] = ["consultation", "procedure", "package", "other"];

/** The clinic's price list: one click adds a service to a bill. */
export default function ServicesPage() {
    const can = useCan();
    const gst = !!useClinic().settings?.gstEnabled;
    const [items, setItems] = useState<Service[] | null>(null);
    const [doctors, setDoctors] = useState<DoctorOption[]>([]);
    const [edit, setEdit] = useState<Service | "new" | null>(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        try { setItems((await api.get("/clinic/services", { params: { all: 1 } })).data.items || []); } catch (e) { setError(errMsg(e)); setItems([]); }
    }, []);
    useEffect(() => { load(); api.get("/clinic/doctors").then((r) => setDoctors(r.data.items || [])).catch(() => {}); }, [load]);

    if (!can("clinicSettings")) return <p className="ui-empty">{t("clinic.noAccess")}</p>;
    const docName = (id: string | null) => doctors.find((d) => d.id === id)?.name;

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <Link href="/hospital/clinic/billing" className="ui-btn-soft ui-btn-sm" aria-label={t("common.back")}><ArrowLeft className="h-4 w-4" /></Link>
                <div className="mr-auto">
                    <h1 className="ui-title">{t("bill.priceList")}</h1>
                    <p className="ui-subtitle">{t("svc.subtitle")}</p>
                </div>
                <button type="button" className="ui-btn-primary" onClick={() => setEdit("new")}><Plus className="h-4 w-4" /> {t("svc.add")}</button>
            </div>
            {error && <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">{error}</p>}
            <section className="ui-card overflow-hidden">
                {items === null ? <div className="flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
                    : items.length === 0 ? <p className="ui-empty">{t("svc.none")}</p> : (
                        <ul className="divide-y divide-slate-100">
                            {items.map((s) => (
                                <li key={s.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${s.active ? "" : "opacity-50"}`}>
                                    <div className="mr-auto min-w-0">
                                        <p className="text-sm font-medium text-slate-900">{s.name}{!s.active && <span className="ml-2 text-xs font-normal text-slate-500">{t("svc.hidden")}</span>}</p>
                                        <p className="text-xs text-slate-500">{t(`svc.kind.${s.kind}`)}{s.doctorId ? ` · Dr. ${docName(s.doctorId) || ""}` : ""}{gst && s.gstRate ? ` · GST ${s.gstRate}%` : ""}{s.sacCode ? ` · SAC ${s.sacCode}` : ""}</p>
                                    </div>
                                    <span className="text-sm font-semibold text-slate-900">{rs(s.pricePaise)}</span>
                                    <button type="button" className="ui-btn-soft ui-btn-sm" onClick={() => setEdit(s)} aria-label={t("svc.edit")}><Pencil className="h-3.5 w-3.5" /></button>
                                </li>
                            ))}
                        </ul>
                    )}
            </section>
            {edit && <ServiceDialog service={edit === "new" ? null : edit} doctors={doctors} gst={gst} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
        </div>
    );
}

function ServiceDialog({ service, doctors, gst, onClose, onSaved }: { service: Service | null; doctors: DoctorOption[]; gst: boolean; onClose: () => void; onSaved: () => void }) {
    const [name, setName] = useState(service?.name || "");
    const [kind, setKind] = useState<Service["kind"]>(service?.kind || "consultation");
    const [price, setPrice] = useState(service ? paiseInput(service.pricePaise) : "");
    const [gstRate, setGstRate] = useState(service?.gstRate || 0);
    const [sac, setSac] = useState(service?.sacCode || "");
    const [doctorId, setDoctorId] = useState(service?.doctorId || "");
    const [active, setActive] = useState(service?.active ?? true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const save = async () => {
        const pricePaise = toPaise(price);
        if (!name.trim()) { setError(t("svc.nameNeeded")); return; }
        if (Number.isNaN(pricePaise)) { setError(t("bill.checkPrices")); return; }
        setBusy(true); setError("");
        const body = { name, kind, pricePaise, gstRate, sacCode: sac, doctorId: doctorId || null, active };
        try {
            if (service) await api.put(`/clinic/services/${service.id}`, body); else await api.post("/clinic/services", body);
            onSaved();
        } catch (e) { setError(errMsg(e)); setBusy(false); }
    };

    return (
        <Dialog title={service ? t("svc.edit") : t("svc.add")} onClose={onClose}>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
                <label className="block"><span className="ui-label">{t("svc.name")}</span>
                    <input className="ui-input" autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={t("svc.nameHint")} />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block"><span className="ui-label">{t("svc.kind")}</span>
                        <select className="ui-input" value={kind} onChange={(e) => setKind(e.target.value as Service["kind"])}>
                            {KINDS.map((k) => <option key={k} value={k}>{t(`svc.kind.${k}`)}</option>)}
                        </select>
                    </label>
                    <label className="block"><span className="ui-label">{t("bill.price")} (₹)</span>
                        <input className="ui-input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                    </label>
                    <label className="block"><span className="ui-label">{t("svc.doctor")}</span>
                        <select className="ui-input" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                            <option value="">{t("svc.anyDoctor")}</option>
                            {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name}</option>)}
                        </select>
                    </label>
                    {gst && (
                        <>
                            <label className="block"><span className="ui-label">GST</span>
                                <select className="ui-input" value={gstRate} onChange={(e) => setGstRate(Number(e.target.value))}>
                                    {GST_RATES.map((g) => <option key={g} value={g}>{g === 0 ? t("svc.exempt") : `${g}%`}</option>)}
                                </select>
                            </label>
                            <label className="block"><span className="ui-label">{t("svc.sac")}</span>
                                <input className="ui-input" inputMode="numeric" value={sac} maxLength={8} onChange={(e) => setSac(e.target.value.replace(/\D/g, ""))} placeholder="9993" />
                            </label>
                        </>
                    )}
                </div>
                {kind === "consultation" && <p className="ui-hint">{t("svc.consultHint")}</p>}
                {service && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> {t("svc.active")}</label>}
                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
                <button type="submit" className="ui-btn-primary w-full justify-center" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {t("common.save")}</button>
            </form>
        </Dialog>
    );
}
