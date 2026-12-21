"use client";

import { t } from "@/i18n";
import { PatientFull, isoDay } from "./shared";

export const BLOOD_GROUPS = ["unknown", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/** Form state for registering or editing a patient (all strings, as typed). */
export interface PatientForm {
    name: string; sex: "" | "male" | "female" | "other"; ageMode: "age" | "dob"; ageYears: string; dob: string;
    mobile: string; address: string; bloodGroup: string; allergies: string; chronicConditions: string;
    preferredLanguage: "en" | "hi" | "gu"; abhaNumber: string; abhaAddress: string;
    emergencyName: string; emergencyRelation: string; emergencyPhone: string;
}

export const emptyPatientForm = (defaultLanguage: "en" | "hi" | "gu" = "en"): PatientForm => ({
    name: "", sex: "", ageMode: "age", ageYears: "", dob: "", mobile: "", address: "", bloodGroup: "unknown",
    allergies: "", chronicConditions: "", preferredLanguage: defaultLanguage, abhaNumber: "", abhaAddress: "",
    emergencyName: "", emergencyRelation: "", emergencyPhone: "",
});

export const formFromPatient = (p: PatientFull): PatientForm => ({
    name: p.name, sex: p.sex, ageMode: p.dob ? "dob" : "age", ageYears: p.ageYears != null ? String(p.ageYears) : p.age != null && !p.dob ? String(p.age) : "",
    dob: p.dob ? isoDay(p.dob) : "", mobile: p.mobile || "", address: p.address, bloodGroup: p.bloodGroup || "unknown",
    allergies: p.allergies, chronicConditions: p.chronicConditions, preferredLanguage: p.preferredLanguage || "en",
    abhaNumber: p.abhaNumber, abhaAddress: p.abhaAddress,
    emergencyName: p.emergencyContact?.name || "", emergencyRelation: p.emergencyContact?.relation || "", emergencyPhone: p.emergencyContact?.phone || "",
});

/** Request body for POST/PUT /clinic/patients. */
export const bodyFromForm = (f: PatientForm) => ({
    name: f.name, sex: f.sex,
    ...(f.ageMode === "dob" ? { dob: f.dob || null } : { ageYears: f.ageYears === "" ? null : f.ageYears }),
    mobile: f.mobile.trim(), address: f.address, bloodGroup: f.bloodGroup, allergies: f.allergies,
    chronicConditions: f.chronicConditions, preferredLanguage: f.preferredLanguage,
    abhaNumber: f.abhaNumber, abhaAddress: f.abhaAddress,
    emergencyContact: { name: f.emergencyName, relation: f.emergencyRelation, phone: f.emergencyPhone },
});

type Set = (patch: Partial<PatientForm>) => void;

/** Name, sex, age/DOB, mobile: the four things the front desk always asks. */
export function BasicFields({ f, set, autoFocus, onMobileBlur }: { f: PatientForm; set: Set; autoFocus?: boolean; onMobileBlur?: () => void }) {
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
                <label className="ui-label" htmlFor="pf-name">{t("patient.name")} *</label>
                <input id="pf-name" className="ui-input" autoFocus={autoFocus} autoComplete="off" maxLength={120} value={f.name} onChange={(e) => set({ name: e.target.value })} />
            </div>
            <div>
                <span className="ui-label">{t("patient.sex")} *</span>
                <div className="ui-segmented w-full" role="radiogroup" aria-label={t("patient.sex")}>
                    {(["male", "female", "other"] as const).map((s) => (
                        <button key={s} type="button" role="radio" aria-checked={f.sex === s}
                            className={`ui-segment flex-1 ${f.sex === s ? "ui-segment-active" : ""}`} onClick={() => set({ sex: s })}>
                            {t(`patient.sex.${s}`)}
                        </button>
                    ))}
                </div>
            </div>
            <div>
                <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-[13px] font-medium text-slate-700" htmlFor={f.ageMode === "age" ? "pf-age" : "pf-dob"}>
                        {f.ageMode === "age" ? t("patient.age") : t("patient.dob")} *
                    </label>
                    <button type="button" className="text-xs font-medium text-blue-600 hover:underline"
                        onClick={() => set({ ageMode: f.ageMode === "age" ? "dob" : "age" })}>
                        {f.ageMode === "age" ? t("patient.useDob") : t("patient.useAge")}
                    </button>
                </div>
                {f.ageMode === "age" ? (
                    <input id="pf-age" className="ui-input" inputMode="numeric" maxLength={3} value={f.ageYears}
                        onChange={(e) => set({ ageYears: e.target.value.replace(/\D/g, "") })} placeholder={t("patient.agePlaceholder")} />
                ) : (
                    <input id="pf-dob" type="date" className="ui-input" max={isoDay()} value={f.dob} onChange={(e) => set({ dob: e.target.value })} />
                )}
            </div>
            <div className="sm:col-span-2">
                <label className="ui-label" htmlFor="pf-mobile">{t("patient.mobile")}</label>
                <input id="pf-mobile" className="ui-input" inputMode="tel" maxLength={14} autoComplete="off" value={f.mobile}
                    onChange={(e) => set({ mobile: e.target.value.replace(/[^\d+\s-]/g, "") })} onBlur={onMobileBlur} placeholder={t("login.mobilePlaceholder")} />
            </div>
        </div>
    );
}

/** Everything else: optional at registration. */
export function MoreFields({ f, set }: { f: PatientForm; set: Set }) {
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            <div>
                <label className="ui-label" htmlFor="pf-allergies">{t("patient.allergies")}</label>
                <input id="pf-allergies" className="ui-input" maxLength={500} value={f.allergies} onChange={(e) => set({ allergies: e.target.value })} placeholder={t("patient.allergiesPlaceholder")} />
            </div>
            <div>
                <label className="ui-label" htmlFor="pf-chronic">{t("patient.chronic")}</label>
                <input id="pf-chronic" className="ui-input" maxLength={500} value={f.chronicConditions} onChange={(e) => set({ chronicConditions: e.target.value })} placeholder={t("patient.chronicPlaceholder")} />
            </div>
            <div>
                <label className="ui-label" htmlFor="pf-blood">{t("patient.bloodGroup")}</label>
                <select id="pf-blood" className="ui-input" value={f.bloodGroup} onChange={(e) => set({ bloodGroup: e.target.value })}>
                    {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g === "unknown" ? t("patient.bloodUnknown") : g}</option>)}
                </select>
            </div>
            <div>
                <label className="ui-label" htmlFor="pf-lang">{t("patient.language")}</label>
                <select id="pf-lang" className="ui-input" value={f.preferredLanguage} onChange={(e) => set({ preferredLanguage: e.target.value as PatientForm["preferredLanguage"] })}>
                    <option value="en">English</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="gu">ગુજરાતી (Gujarati)</option>
                </select>
            </div>
            <div className="sm:col-span-2">
                <label className="ui-label" htmlFor="pf-address">{t("patient.address")}</label>
                <textarea id="pf-address" rows={2} className="ui-input" maxLength={300} value={f.address} onChange={(e) => set({ address: e.target.value })} />
            </div>
            <div>
                <label className="ui-label" htmlFor="pf-abha">{t("patient.abhaNumber")}</label>
                <input id="pf-abha" className="ui-input" inputMode="numeric" maxLength={17} value={f.abhaNumber} onChange={(e) => set({ abhaNumber: e.target.value })} placeholder="12-3456-7890-1234" />
            </div>
            <div>
                <label className="ui-label" htmlFor="pf-abha-addr">{t("patient.abhaAddress")}</label>
                <input id="pf-abha-addr" className="ui-input" maxLength={60} value={f.abhaAddress} onChange={(e) => set({ abhaAddress: e.target.value })} placeholder="name@abdm" />
            </div>
            <fieldset className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
                <legend className="ui-label">{t("patient.emergency")}</legend>
                <input className="ui-input" aria-label={t("patient.emergencyName")} placeholder={t("patient.emergencyName")} maxLength={80} value={f.emergencyName} onChange={(e) => set({ emergencyName: e.target.value })} />
                <input className="ui-input" aria-label={t("patient.emergencyRelation")} placeholder={t("patient.emergencyRelation")} maxLength={40} value={f.emergencyRelation} onChange={(e) => set({ emergencyRelation: e.target.value })} />
                <input className="ui-input" inputMode="tel" aria-label={t("patient.emergencyPhone")} placeholder={t("patient.emergencyPhone")} maxLength={14} value={f.emergencyPhone} onChange={(e) => set({ emergencyPhone: e.target.value })} />
            </fieldset>
        </div>
    );
}
