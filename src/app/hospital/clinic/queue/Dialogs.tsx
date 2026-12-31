"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { Dialog, DoctorOption, PatientSummary, ageSex, errMsg, isoDay } from "../patients/shared";
import RegisterDialog from "../patients/RegisterDialog";
import { PatientPicker, QueueItem, SlotOption, fmtTime, prefillFrom } from "./shared";

/** The chosen patient, with a "change" link. */
function ChosenPatient({ p, onChange }: { p: PatientSummary; onChange: () => void }) {
    return (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2">
            <div className="min-w-0 text-sm">
                <p className="font-medium text-slate-900">{p.name} <span className="text-xs font-normal text-slate-500">{ageSex(p)}</span></p>
                <p className="text-xs text-slate-500">{p.code}{p.mobile ? ` · ${p.mobile}` : ""}</p>
            </div>
            <button type="button" className="ui-btn-soft ui-btn-sm" onClick={onChange}>{t("queue.change")}</button>
        </div>
    );
}

function DoctorSelect({ doctors, value, onChange, id }: { doctors: DoctorOption[]; value: string; onChange: (v: string) => void; id: string }) {
    return (
        <select id={id} className="ui-input" value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">{t("queue.chooseDoctor")}</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name}{d.specialty ? ` · ${d.specialty}` : ""}</option>)}
        </select>
    );
}

/**
 * Walk-in: pick or register the patient, pick the doctor, Enter.
 * The patient is marked arrived at once and gets the next token.
 */
export function WalkInDialog({ doctors, defaultDoctorId, onClose, onDone }: {
    doctors: DoctorOption[]; defaultDoctorId: string; onClose: () => void; onDone: () => void;
}) {
    const [patient, setPatient] = useState<PatientSummary | null>(null);
    const [registering, setRegistering] = useState<string | null>(null);
    const [doctorId, setDoctorId] = useState(defaultDoctorId || (doctors.length === 1 ? doctors[0].id : ""));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [already, setAlready] = useState(false);
    const [result, setResult] = useState<QueueItem | null>(null);

    const submit = async (force = false) => {
        if (!patient || !doctorId) { setError(t(!patient ? "queue.pickPatientFirst" : "queue.pickDoctorFirst")); return; }
        setSaving(true); setError(""); setAlready(false);
        try {
            const r = await api.post("/clinic/walk-in", { patientId: patient.id, doctorId, force });
            setResult(r.data);
        } catch (e: any) {
            if (e?.response?.data?.code === "ALREADY_BOOKED") setAlready(true);
            setError(errMsg(e));
        } finally { setSaving(false); }
    };

    if (registering !== null) {
        return <RegisterDialog prefill={prefillFrom(registering)} onClose={() => setRegistering(null)}
            onCreated={(p) => { setPatient(p); setRegistering(null); }} />;
    }

    if (result) {
        return (
            <Dialog title={t("queue.walkIn")} onClose={onDone}>
                <div className="space-y-4 text-center">
                    <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                    <p className="text-sm text-slate-600">{t("queue.walkInDone", { name: result.patientName, doctor: result.doctorName })}</p>
                    <p className="text-5xl font-bold tracking-tight text-slate-900">{result.token ?? "—"}</p>
                    <p className="text-xs uppercase tracking-wide text-slate-500">{t("queue.tokenNumber")}</p>
                    <button type="button" className="ui-btn-primary w-full" autoFocus onClick={onDone}>{t("common.done")}</button>
                </div>
            </Dialog>
        );
    }

    return (
        <Dialog title={t("queue.walkIn")} onClose={onClose}>
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
                <div>
                    <p className="ui-label">{t("queue.patient")}</p>
                    {patient ? <ChosenPatient p={patient} onChange={() => setPatient(null)} />
                        : <PatientPicker onPick={setPatient} onNew={(typed) => setRegistering(typed)} />}
                </div>
                <div>
                    <label className="ui-label" htmlFor="wi-doctor">{t("queue.doctor")}</label>
                    <DoctorSelect id="wi-doctor" doctors={doctors} value={doctorId} onChange={setDoctorId} />
                </div>
                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" className="ui-btn-secondary" onClick={onClose}>{t("common.cancel")}</button>
                    {already && <button type="button" className="ui-btn-secondary" onClick={() => submit(true)} disabled={saving}>{t("queue.addAnyway")}</button>}
                    <button type="submit" className="ui-btn-primary" disabled={saving || !patient || !doctorId} autoFocus={!!patient}>
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("queue.giveToken")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}

/** Book a future (or later-today) slot from the desk. */
export function BookDialog({ doctors, defaultDoctorId, defaultDate, onClose, onDone }: {
    doctors: DoctorOption[]; defaultDoctorId: string; defaultDate: string; onClose: () => void; onDone: (day: string) => void;
}) {
    const today = isoDay();
    const [patient, setPatient] = useState<PatientSummary | null>(null);
    const [registering, setRegistering] = useState<string | null>(null);
    const [doctorId, setDoctorId] = useState(defaultDoctorId || (doctors.length === 1 ? doctors[0].id : ""));
    const [day, setDay] = useState(defaultDate < today ? today : defaultDate);
    const [slots, setSlots] = useState<SlotOption[] | null>(null);
    const [slotId, setSlotId] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const loadSlots = useCallback(async () => {
        if (!doctorId || !day) { setSlots(null); return; }
        setSlots(null); setSlotId("");
        try {
            const r = await api.get("/clinic/slots", { params: { doctorId, date: day } });
            setSlots(r.data.items || []);
        } catch (e) { setSlots([]); setError(errMsg(e)); }
    }, [doctorId, day]);
    useEffect(() => { loadSlots(); }, [loadSlots]);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!patient || !slotId) { setError(t(!patient ? "queue.pickPatientFirst" : "queue.pickSlotFirst")); return; }
        setSaving(true); setError("");
        try {
            await api.post("/clinic/appointments", { patientId: patient.id, doctorId, slotId });
            onDone(day);
        } catch (err: any) {
            setError(errMsg(err));
            if (err?.response?.data?.code === "SLOT_FULL") loadSlots();
        } finally { setSaving(false); }
    };

    if (registering !== null) {
        return <RegisterDialog prefill={prefillFrom(registering)} onClose={() => setRegistering(null)}
            onCreated={(p) => { setPatient(p); setRegistering(null); }} />;
    }

    return (
        <Dialog title={t("queue.bookTitle")} onClose={onClose} wide>
            <form className="space-y-4" onSubmit={submit}>
                <div>
                    <p className="ui-label">{t("queue.patient")}</p>
                    {patient ? <ChosenPatient p={patient} onChange={() => setPatient(null)} />
                        : <PatientPicker onPick={setPatient} onNew={(typed) => setRegistering(typed)} />}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <label className="ui-label" htmlFor="bk-doctor">{t("queue.doctor")}</label>
                        <DoctorSelect id="bk-doctor" doctors={doctors} value={doctorId} onChange={setDoctorId} />
                    </div>
                    <div>
                        <label className="ui-label" htmlFor="bk-day">{t("queue.date")}</label>
                        <input id="bk-day" type="date" className="ui-input" min={today} value={day} onChange={(e) => setDay(e.target.value)} />
                    </div>
                </div>
                {doctorId && (
                    <div>
                        <p className="ui-label">{t("queue.time")}</p>
                        {slots === null ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                            : slots.length === 0 ? <p className="ui-hint">{t("queue.noSlots")}</p>
                                : (
                                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                                        {slots.map((s) => (
                                            <button key={s.id} type="button" disabled={s.left === 0} onClick={() => setSlotId(s.id)}
                                                className={`rounded-lg border px-2 py-1.5 text-sm ${slotId === s.id ? "border-blue-600 bg-blue-600 text-white" : s.left === 0 ? "border-slate-100 bg-slate-50 text-slate-300 line-through" : "border-slate-200 bg-white text-slate-800 hover:border-blue-400"}`}>
                                                {fmtTime(s.start)}
                                                {s.capacity > 1 && s.left > 0 && <span className={`block text-[10px] ${slotId === s.id ? "text-blue-100" : "text-slate-400"}`}>{t("queue.seatsLeft", { n: s.left })}</span>}
                                            </button>
                                        ))}
                                    </div>
                                )}
                    </div>
                )}
                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" className="ui-btn-secondary" onClick={onClose}>{t("common.cancel")}</button>
                    <button type="submit" className="ui-btn-primary" disabled={saving || !patient || !slotId}>
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("queue.book")}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}

/** Online / AI-call bookings carry a name and phone only: attach the clinic record. */
export function LinkPatientDialog({ item, onClose, onDone }: { item: QueueItem; onClose: () => void; onDone: () => void }) {
    const [registering, setRegistering] = useState<string | null>(null);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const phone = item.patientPhone.replace(/\D/g, "").slice(-10);

    const link = async (p: PatientSummary) => {
        setSaving(true); setError("");
        try {
            await api.post(`/clinic/appointments/${item.id}/patient`, { patientId: p.id });
            onDone();
        } catch (e) { setError(errMsg(e)); setSaving(false); }
    };

    if (registering !== null) {
        const pre = { name: item.patientName, ...(phone.length === 10 ? { mobile: phone } : {}), ...prefillFrom(registering) };
        return <RegisterDialog prefill={pre} onClose={() => setRegistering(null)} onCreated={(p) => { setRegistering(null); link(p); }} />;
    }

    return (
        <Dialog title={t("queue.linkTitle")} onClose={onClose}>
            <div className="space-y-4">
                <p className="text-sm text-slate-600">{t("queue.linkHint", { name: item.patientName, phone: item.patientPhone || "—" })}</p>
                <PatientPicker initial={phone.length === 10 ? phone : item.patientName} onPick={link} onNew={(typed) => setRegistering(typed)} />
                {saving && <Loader2 className="h-5 w-5 animate-spin text-slate-400" />}
                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            </div>
        </Dialog>
    );
}
