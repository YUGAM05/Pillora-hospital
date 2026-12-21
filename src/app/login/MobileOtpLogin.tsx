"use client";

import { useState } from "react";
import { Loader2, Smartphone, KeyRound, ArrowRight } from "lucide-react";
import api from "@/lib/api";
import { setToken, setUser as setStoredUser } from "@/lib/tokenStorage";
import { t } from "@/i18n";

interface Account { accountId: string; name: string; hospitalName: string; role: string }

/** Hospital staff login with a mobile number and a 6-digit code (WhatsApp, SMS fallback). */
export default function MobileOtpLogin() {
    const [phone, setPhone] = useState("");
    const [code, setCode] = useState("");
    const [step, setStep] = useState<"phone" | "code" | "choose">("phone");
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [info, setInfo] = useState("");

    const digits = phone.replace(/\D/g, "").slice(-10);

    const send = async (e?: React.FormEvent) => {
        e?.preventDefault();
        setError(""); setInfo("");
        if (!/^[6-9]\d{9}$/.test(digits)) { setError("Enter a valid 10-digit mobile number."); return; }
        setLoading(true);
        try {
            await api.post("/auth/staff/otp/send", { phone: digits });
            setStep("code"); setCode("");
            setInfo(t("login.codeSentTo", { mobile: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` }));
        } catch (err: any) {
            setError(err?.response?.data?.message || "Could not send the code. Please try again.");
        } finally { setLoading(false); }
    };

    const verify = async (e?: React.FormEvent, accountId?: string) => {
        e?.preventDefault();
        setError("");
        if (!/^\d{6}$/.test(code)) { setError("Enter the 6-digit code."); return; }
        setLoading(true);
        try {
            const { data } = await api.post("/auth/staff/otp/verify", { phone: digits, code, accountId });
            setToken(data.token);
            setStoredUser(JSON.stringify({ _id: data._id, name: data.name, email: data.email, role: data.role, status: data.status }));
            window.dispatchEvent(new Event("storage"));
            window.location.replace(data.isPasswordResetRequired ? "/auth/change-password" : "/hospital/dashboard");
        } catch (err: any) {
            if (err?.response?.status === 409 && err.response.data?.code === "CHOOSE_ACCOUNT") {
                setAccounts(err.response.data.accounts || []);
                setStep("choose");
            } else {
                setError(err?.response?.data?.message || "Could not log in. Please try again.");
            }
        } finally { setLoading(false); }
    };

    return (
        <div className="space-y-5">
            {error && <p className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-xs font-bold text-rose-600" role="alert">{error}</p>}
            {info && step === "code" && <p className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-xs font-bold text-emerald-700">{info}</p>}

            {step === "phone" && (
                <form onSubmit={send} className="space-y-5">
                    <div className="space-y-2">
                        <label htmlFor="otp-phone" className="ml-1 text-[10px] font-black uppercase tracking-widest text-slate-400">{t("login.mobile")}</label>
                        <div className="relative">
                            <Smartphone className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                            <span className="absolute left-12 top-1/2 -translate-y-1/2 font-bold text-slate-500">+91</span>
                            <input id="otp-phone" required inputMode="numeric" autoComplete="tel-national" value={phone}
                                onChange={(e) => setPhone(e.target.value)} placeholder={t("login.mobilePlaceholder")}
                                className="w-full rounded-2xl border border-slate-100 bg-slate-50 py-4 pl-[5.5rem] pr-4 font-bold text-slate-900 outline-none transition-all focus:border-blue-200 focus:bg-white focus:ring-4 focus:ring-blue-50" />
                        </div>
                    </div>
                    <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-3 rounded-2xl bg-blue-600 py-5 text-sm font-black uppercase tracking-widest text-white shadow-2xl shadow-blue-200 transition-all hover:bg-blue-700 disabled:opacity-70">
                        {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <>{t("login.sendCode")} <ArrowRight className="h-4 w-4" /></>}
                    </button>
                </form>
            )}

            {step === "code" && (
                <form onSubmit={verify} className="space-y-5">
                    <div className="space-y-2">
                        <label htmlFor="otp-code" className="ml-1 text-[10px] font-black uppercase tracking-widest text-slate-400">{t("login.code")}</label>
                        <div className="relative">
                            <KeyRound className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                            <input id="otp-code" required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                                className="w-full rounded-2xl border border-slate-100 bg-slate-50 py-4 pl-12 pr-4 font-bold tracking-[0.4em] text-slate-900 outline-none transition-all focus:border-blue-200 focus:bg-white focus:ring-4 focus:ring-blue-50" />
                        </div>
                    </div>
                    <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-3 rounded-2xl bg-blue-600 py-5 text-sm font-black uppercase tracking-widest text-white shadow-2xl shadow-blue-200 transition-all hover:bg-blue-700 disabled:opacity-70">
                        {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <>{t("login.verify")} <ArrowRight className="h-4 w-4" /></>}
                    </button>
                    <div className="flex justify-between text-xs font-bold">
                        <button type="button" className="text-slate-500 hover:underline" onClick={() => { setStep("phone"); setError(""); }}>{t("login.changeNumber")}</button>
                        <button type="button" className="text-blue-600 hover:underline" disabled={loading} onClick={() => send()}>{t("login.resend")}</button>
                    </div>
                </form>
            )}

            {step === "choose" && (
                <div className="space-y-3">
                    <p className="text-sm font-medium text-slate-600">{t("login.chooseAccount")}</p>
                    {accounts.map((a) => (
                        <button key={a.accountId} type="button" disabled={loading} onClick={() => verify(undefined, a.accountId)}
                            className="w-full rounded-2xl border border-slate-200 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50 disabled:opacity-60">
                            <span className="block font-bold text-slate-900">{a.hospitalName}</span>
                            <span className="text-xs text-slate-500">{a.name} · {t(`role.${a.role}`)}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
