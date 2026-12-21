"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, CircleAlert, Loader2, ShieldQuestion } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";

/** Scanned from the QR code on a printed prescription: is it genuine? No medicines or patient details. */
const BASE = String(api.defaults.baseURL || "").replace(/\/$/, "");

interface Result {
    valid: boolean; status: "final" | "superseded"; rxNumber: string; version: number; date: string;
    clinic: { name: string; address?: string; phone?: string };
    doctor: { name: string; qualification?: string; registrationNumber?: string };
}

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : "");

export default function VerifyRx({ params }: { params: { code: string } }) {
    const [r, setR] = useState<Result | null>(null);
    const [state, setState] = useState<"loading" | "ok" | "notFound" | "offline">("loading");

    useEffect(() => {
        (async () => {
            try {
                const res = await fetch(`${BASE}/clinic-public/verify/${encodeURIComponent(params.code)}`, { cache: "no-store" });
                if (res.status === 404) { setState("notFound"); return; }
                if (!res.ok) { setState("offline"); return; }
                setR(await res.json()); setState("ok");
            } catch { setState("offline"); }
        })();
    }, [params.code]);

    return (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-50">
            <main className="mx-auto max-w-md p-4 pt-16 sm:p-6 sm:pt-24">
                {state === "loading" && <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" />}
                {state === "notFound" && (
                    <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
                        <ShieldQuestion className="mx-auto h-12 w-12 text-rose-500" />
                        <h1 className="mt-3 text-lg font-semibold text-slate-900">{t("verify.notFound")}</h1>
                        <p className="mt-1 text-sm text-slate-600">{t("verify.notFoundHint")}</p>
                    </div>
                )}
                {state === "offline" && <p className="rounded-2xl bg-white p-6 text-center text-slate-700 shadow-sm">{t("rxp.offline")}</p>}
                {r && state === "ok" && (
                    <div className={`rounded-2xl border bg-white p-6 shadow-sm ${r.valid ? "border-emerald-200" : "border-amber-200"}`}>
                        <div className="text-center">
                            {r.valid ? <BadgeCheck className="mx-auto h-12 w-12 text-emerald-600" /> : <CircleAlert className="mx-auto h-12 w-12 text-amber-500" />}
                            <h1 className="mt-3 text-lg font-semibold text-slate-900">{r.valid ? t("verify.genuine") : t("verify.replaced")}</h1>
                            {!r.valid && <p className="mt-1 text-sm text-slate-600">{t("verify.replacedHint")}</p>}
                        </div>
                        <dl className="mt-5 grid grid-cols-[7rem_1fr] gap-y-2 border-t border-slate-100 pt-4 text-sm">
                            <dt className="text-slate-500">{t("verify.number")}</dt><dd className="font-medium text-slate-900">{r.rxNumber}{r.version > 1 ? ` · v${r.version}` : ""}</dd>
                            <dt className="text-slate-500">{t("verify.date")}</dt><dd className="text-slate-900">{fmt(r.date)}</dd>
                            <dt className="text-slate-500">{t("verify.doctor")}</dt><dd className="text-slate-900">Dr. {r.doctor.name}{r.doctor.qualification ? `, ${r.doctor.qualification}` : ""}</dd>
                            {r.doctor.registrationNumber && <><dt className="text-slate-500">{t("verify.reg")}</dt><dd className="text-slate-900">{r.doctor.registrationNumber}</dd></>}
                            <dt className="text-slate-500">{t("verify.clinic")}</dt><dd className="text-slate-900">{r.clinic.name}{r.clinic.address && <span className="block text-xs text-slate-500">{r.clinic.address}</span>}{r.clinic.phone && <span className="block text-xs text-slate-500">{r.clinic.phone}</span>}</dd>
                        </dl>
                        <p className="mt-5 text-xs text-slate-400">{t("verify.privacy")}</p>
                    </div>
                )}
            </main>
        </div>
    );
}
