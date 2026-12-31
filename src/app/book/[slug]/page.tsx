"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarCheck2, Loader2, MapPin, Stethoscope } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";

/**
 * Public booking page for one clinic: doctor → day → time → name/age/mobile → code.
 * Pay at the clinic; no login. Plain fetch so a logged-in staff token is never sent.
 */
const BASE = String(api.defaults.baseURL || "").replace(/\/$/, "");
const IST = "Asia/Kolkata";

interface Clinic { name: string; city: string; address: string }
interface Doc { id: string; name: string; specialty?: string; fee: number }
interface Booked { clinic: string; doctor: string; slotTime: string; patientCode: string }

const call = async (path: string, init?: RequestInit) => {
    const r = await fetch(`${BASE}/clinic-public${path}`, { ...init, headers: { "content-type": "application/json" }, cache: "no-store" });
    const json = await r.json().catch(() => ({}));
    return { status: r.status, json };
};

const dayKey = (d: Date) => new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const plusDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: IST });
const fmtLong = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: IST });
const partOfDay = (iso: string) => {
    const h = Number(new Date(iso).toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: IST }));
    return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
};

export default function BookPage({ params }: { params: { slug: string } }) {
    const slug = encodeURIComponent(params.slug);
    const [state, setState] = useState<"loading" | "ready" | "off" | "error">("loading");
    const [clinic, setClinic] = useState<Clinic | null>(null);
    const [doctors, setDoctors] = useState<Doc[]>([]);
    const [today, setToday] = useState(dayKey(new Date()));
    const [doctorId, setDoctorId] = useState("");
    const [day, setDay] = useState(today);
    const [slots, setSlots] = useState<{ id: string; start: string }[] | null>(null);
    const [slot, setSlot] = useState<{ id: string; start: string } | null>(null);
    const [form, setForm] = useState({ name: "", sex: "", ageYears: "", mobile: "" });
    const [codeSent, setCodeSent] = useState(false);
    const [code, setCode] = useState("");
    const [consent, setConsent] = useState({ treatment: false, messages: false });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [booked, setBooked] = useState<Booked | null>(null);

    useEffect(() => {
        call(`/book/${slug}`).then(({ status, json }) => {
            if (status === 404) { setState("off"); return; }
            if (status !== 200) { setState("error"); return; }
            setClinic(json.clinic); setDoctors(json.doctors || []); setToday(json.today); setDay(json.today);
            if ((json.doctors || []).length === 1) setDoctorId(json.doctors[0].id);
            setState("ready");
        }).catch(() => setState("error"));
    }, [slug]);

    const loadSlots = useCallback(async () => {
        if (!doctorId) return;
        setSlots(null); setSlot(null);
        try {
            const { json } = await call(`/book/${slug}/slots?doctorId=${encodeURIComponent(doctorId)}&date=${day}`);
            setSlots(json.items || []);
        } catch { setSlots([]); }
    }, [slug, doctorId, day]);
    useEffect(() => { loadSlots(); }, [loadSlots]);

    const days = useMemo(() => Array.from({ length: 14 }, (_, i) => plusDays(today, i)), [today]);
    const grouped = useMemo(() => {
        const g: Record<string, { id: string; start: string }[]> = { morning: [], afternoon: [], evening: [] };
        for (const s of slots || []) g[partOfDay(s.start)].push(s);
        return g;
    }, [slots]);
    const doctor = doctors.find((d) => d.id === doctorId);
    const mobile = form.mobile.replace(/\D/g, "").slice(-10);
    const detailsOk = form.name.trim().length >= 2 && !!form.sex && Number(form.ageYears) > 0 && Number(form.ageYears) <= 120 && mobile.length === 10;

    const sendCode = async () => {
        setBusy(true); setError("");
        try {
            const { status, json } = await call(`/book/${slug}/otp`, { method: "POST", body: JSON.stringify({ mobile }) });
            if (status === 200) { setCodeSent(true); setCode(""); } else setError(json.message || t("book.failed"));
        } catch { setError(t("book.failed")); } finally { setBusy(false); }
    };

    const confirm = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!slot) return;
        if (!consent.treatment) { setError(t("book.consentNeeded")); return; }
        setBusy(true); setError("");
        try {
            const { status, json } = await call(`/book/${slug}`, {
                method: "POST",
                body: JSON.stringify({ mobile, code, doctorId, slotId: slot.id, name: form.name.trim(), sex: form.sex, ageYears: Number(form.ageYears), consent }),
            });
            if (status === 201) { setBooked(json); return; }
            setError(json.message || t("book.failed"));
            if (json.code === "SLOT_FULL" || json.code === "SLOT_GONE") loadSlots();
        } catch { setError(t("book.failed")); } finally { setBusy(false); }
    };

    const shell = (body: React.ReactNode) => (
        // Full screen over the site's own header and footer: this page is for patients.
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-50">
            <div className="mx-auto max-w-xl space-y-4 px-4 py-6">{body}</div>
        </div>
    );

    if (state === "loading") return shell(<div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>);
    if (state !== "ready" || !clinic) return shell(<p className="ui-card p-6 text-center text-sm text-slate-600">{t(state === "off" ? "book.notAvailable" : "book.loadFailed")}</p>);

    const header = (
        <header className="ui-card p-5">
            <h1 className="text-lg font-semibold text-slate-900">{clinic.name}</h1>
            {(clinic.address || clinic.city) && <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-500"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{[clinic.address, clinic.city].filter(Boolean).join(", ")}</p>}
        </header>
    );

    if (booked) {
        return shell(<>
            {header}
            <section className="ui-card space-y-3 p-6 text-center">
                <CalendarCheck2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h2 className="text-lg font-semibold text-slate-900">{t("book.done")}</h2>
                <p className="text-sm text-slate-700">{booked.doctor}<br /><span className="font-medium">{fmtLong(booked.slotTime)}</span></p>
                <p className="text-sm text-slate-600">{t("book.yourId")} <span className="font-mono font-semibold">{booked.patientCode}</span></p>
                <p className="text-sm text-slate-500">{t("book.arriveEarly")}</p>
            </section>
        </>);
    }

    return shell(<>
        {header}

        {doctors.length === 0 ? <p className="ui-card p-5 text-sm text-slate-600">{t("book.noDoctors")}</p> : (
            <section className="ui-card space-y-3 p-5">
                <h2 className="text-sm font-semibold text-slate-900">1. {t("book.chooseDoctor")}</h2>
                <div className="grid gap-2">
                    {doctors.map((d) => (
                        <button key={d.id} type="button" onClick={() => { setDoctorId(d.id); setCodeSent(false); }}
                            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left ${doctorId === d.id ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white hover:border-blue-300"}`}>
                            <Stethoscope className="h-5 w-5 shrink-0 text-blue-600" />
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-medium text-slate-900">Dr. {d.name}</span>
                                {d.specialty && <span className="block text-xs text-slate-500">{d.specialty}</span>}
                            </span>
                            {d.fee > 0 && <span className="text-sm text-slate-600">₹{d.fee}</span>}
                        </button>
                    ))}
                </div>
            </section>
        )}

        {doctor && (
            <section className="ui-card space-y-3 p-5">
                <h2 className="text-sm font-semibold text-slate-900">2. {t("book.chooseTime")}</h2>
                <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                    {days.map((d) => {
                        const dt = new Date(`${d}T00:00:00+05:30`);
                        return (
                            <button key={d} type="button" onClick={() => setDay(d)}
                                className={`flex w-14 shrink-0 flex-col items-center rounded-xl border py-1.5 ${day === d ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700"}`}>
                                <span className="text-[11px] uppercase">{d === today ? t("book.today") : dt.toLocaleDateString("en-IN", { weekday: "short", timeZone: IST })}</span>
                                <span className="text-base font-semibold">{dt.toLocaleDateString("en-IN", { day: "numeric", timeZone: IST })}</span>
                                <span className="text-[10px]">{dt.toLocaleDateString("en-IN", { month: "short", timeZone: IST })}</span>
                            </button>
                        );
                    })}
                </div>
                {slots === null ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                    : slots.length === 0 ? <p className="text-sm text-slate-500">{t("book.noTimes")}</p>
                        : (["morning", "afternoon", "evening"] as const).filter((p) => grouped[p].length).map((p) => (
                            <div key={p}>
                                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">{t(`book.${p}`)}</p>
                                <div className="grid grid-cols-4 gap-2">
                                    {grouped[p].map((s) => (
                                        <button key={s.id} type="button" onClick={() => setSlot(s)}
                                            className={`rounded-lg border px-2 py-2 text-sm ${slot?.id === s.id ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-800 hover:border-blue-400"}`}>
                                            {fmtTime(s.start)}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ))}
            </section>
        )}

        {slot && (
            <form onSubmit={confirm} className="ui-card space-y-4 p-5">
                <h2 className="text-sm font-semibold text-slate-900">3. {t("book.yourDetails")}</h2>
                <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">Dr. {doctor?.name} · {fmtLong(slot.start)}</p>
                <div>
                    <label className="ui-label" htmlFor="b-name">{t("book.name")}</label>
                    <input id="b-name" className="ui-input" autoComplete="name" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <p className="ui-label">{t("book.sex")}</p>
                        <div className="ui-segmented w-full">
                            {(["male", "female", "other"] as const).map((x) => (
                                <button key={x} type="button" onClick={() => setForm({ ...form, sex: x })} className={`ui-segment flex-1 ${form.sex === x ? "ui-segment-active" : ""}`}>{t(`book.sex.${x}`)}</button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <label className="ui-label" htmlFor="b-age">{t("book.age")}</label>
                        <input id="b-age" className="ui-input" inputMode="numeric" maxLength={3} value={form.ageYears} onChange={(e) => setForm({ ...form, ageYears: e.target.value.replace(/\D/g, "") })} />
                    </div>
                </div>
                <div>
                    <label className="ui-label" htmlFor="b-mobile">{t("book.mobile")}</label>
                    <div className="flex gap-2">
                        <input id="b-mobile" className="ui-input" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} value={form.mobile}
                            onChange={(e) => { setForm({ ...form, mobile: e.target.value }); setCodeSent(false); }} placeholder="98765 43210" />
                        <button type="button" className="ui-btn-secondary shrink-0" disabled={!detailsOk || busy} onClick={sendCode}>
                            {busy && !codeSent ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{t(codeSent ? "book.resend" : "book.sendCode")}
                        </button>
                    </div>
                    {!detailsOk && <p className="ui-hint">{t("book.fillFirst")}</p>}
                </div>
                {codeSent && (
                    <>
                        <div>
                            <label className="ui-label" htmlFor="b-code">{t("book.code", { last: mobile.slice(-4) })}</label>
                            <input id="b-code" className="ui-input text-center font-mono text-lg tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
                                value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
                        </div>
                        <label className="flex items-start gap-2 text-sm text-slate-700">
                            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={consent.treatment} onChange={(e) => setConsent({ ...consent, treatment: e.target.checked })} />
                            <span>{t("book.consentTreatment", { clinic: clinic.name })}</span>
                        </label>
                        <label className="flex items-start gap-2 text-sm text-slate-700">
                            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={consent.messages} onChange={(e) => setConsent({ ...consent, messages: e.target.checked })} />
                            <span>{t("book.consentMessages")}</span>
                        </label>
                        <button type="submit" className="ui-btn-primary w-full" disabled={busy || code.length !== 6}>
                            {busy && <Loader2 className="h-4 w-4 animate-spin" />} {t("book.confirm")}
                        </button>
                        <p className="text-center text-xs text-slate-500">{t("book.payAtClinic")}</p>
                    </>
                )}
                {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            </form>
        )}
        {!slot && error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
    </>);
}
