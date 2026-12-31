"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CalendarClock, Download, FlaskConical, Loader2, Pill } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";

/** The patient's own prescription, opened from the WhatsApp / SMS link. No login. */
const BASE = String(api.defaults.baseURL || "").replace(/\/$/, "");

interface Item { medicineName: string; dose: string; frequency: string; duration: string; timing: string; notes: string; timingLabel: string; frequencyWords: string }
interface Data {
    clinic: { name: string; tagline?: string; address?: string; phone?: string };
    doctor: { name: string; qualification?: string; registrationNumber?: string };
    patient: { name: string; code: string; ageSex: string };
    rxNumber: string; version: number; status: "final" | "superseded"; date: string;
    diagnosis: string; followUpDate: string | null; items: Item[]; investigations: string[]; notes: string; expiresAt: string;
}

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : "");

export default function PatientRx({ params }: { params: { token: string } }) {
    const [d, setD] = useState<Data | null>(null);
    const [state, setState] = useState<"loading" | "ok" | "expired" | "invalid" | "offline">("loading");
    const token = encodeURIComponent(params.token);

    useEffect(() => {
        (async () => {
            try {
                const r = await fetch(`${BASE}/clinic-public/rx/${token}`, { cache: "no-store" });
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
                            <div className="mt-4 grid gap-1 border-t border-slate-100 pt-3 text-sm sm:grid-cols-2">
                                <p><span className="text-slate-500">{t("rxp.doctor")}</span> <span className="font-medium text-slate-900">Dr. {d.doctor.name}</span>{d.doctor.qualification && <span className="text-slate-500">, {d.doctor.qualification}</span>}</p>
                                <p><span className="text-slate-500">{t("rxp.patient")}</span> <span className="font-medium text-slate-900">{d.patient.name}</span> <span className="text-slate-500">{d.patient.ageSex}</span></p>
                                <p className="text-slate-500">{d.rxNumber}{d.version > 1 ? ` · v${d.version}` : ""} · {fmt(d.date)}</p>
                                {d.doctor.registrationNumber && <p className="text-slate-500">{t("rxp.reg")} {d.doctor.registrationNumber}</p>}
                            </div>
                        </header>

                        {d.status === "superseded" && (
                            <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t("rxp.superseded")}
                            </p>
                        )}

                        {d.diagnosis && <p className="rounded-2xl bg-white p-4 text-sm shadow-sm"><span className="text-slate-500">{t("rxp.diagnosis")}</span> <span className="text-slate-900">{d.diagnosis}</span></p>}

                        {d.items.length > 0 && (
                            <section className="space-y-2">
                                <h2 className="flex items-center gap-2 px-1 text-sm font-semibold text-slate-700"><Pill className="h-4 w-4" /> {t("rxp.medicines")}</h2>
                                {d.items.map((i, k) => (
                                    <article key={k} className="rounded-2xl bg-white p-4 shadow-sm">
                                        <p className="text-base font-semibold text-slate-900">{i.medicineName}{i.dose && <span className="font-normal text-slate-500"> · {i.dose}</span>}</p>
                                        {(i.frequency || (i.timingLabel && i.timing !== "any")) && (
                                            <p className="mt-1 text-sm text-slate-800">
                                                {i.frequencyWords || i.frequency}
                                                {i.frequencyWords && i.frequency && <span className="text-slate-400"> ({i.frequency})</span>}
                                                {i.timingLabel && i.timing !== "any" && <>{i.frequency ? " · " : ""}{i.timingLabel}</>}
                                            </p>
                                        )}
                                        {i.duration && <p className="text-sm text-slate-500">{t("rxp.for", { duration: i.duration })}</p>}
                                        {i.notes && <p className="mt-1 text-sm italic text-slate-600">{i.notes}</p>}
                                    </article>
                                ))}
                            </section>
                        )}

                        {d.investigations.length > 0 && (
                            <section className="rounded-2xl bg-white p-4 shadow-sm">
                                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700"><FlaskConical className="h-4 w-4" /> {t("rxp.tests")}</h2>
                                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-slate-800">{d.investigations.map((x) => <li key={x}>{x}</li>)}</ul>
                            </section>
                        )}
                        {d.notes && (
                            <section className="rounded-2xl bg-white p-4 shadow-sm">
                                <h2 className="text-sm font-semibold text-slate-700">{t("rxp.advice")}</h2>
                                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{d.notes}</p>
                            </section>
                        )}
                        {d.followUpDate && (
                            <p className="flex items-center gap-2 rounded-2xl bg-indigo-50 p-4 text-sm text-indigo-900"><CalendarClock className="h-4 w-4" /> {t("rxp.followUp", { date: fmt(d.followUpDate) })}</p>
                        )}

                        <a href={`${BASE}/clinic-public/rx/${token}/pdf`} target="_blank" rel="noopener noreferrer"
                            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-base font-medium text-white shadow-sm hover:bg-blue-700">
                            <Download className="h-5 w-5" /> {t("rxp.download")}
                        </a>
                        <p className="text-center text-xs text-slate-400">{t("rxp.expires", { date: fmt(d.expiresAt) })}</p>
                    </>
                )}
            </main>
        </div>
    );
}
