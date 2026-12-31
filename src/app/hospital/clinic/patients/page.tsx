"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Plus, Search } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { PatientSummary, ageSex, errMsg, fmtDate, typingInField } from "./shared";
import RegisterDialog from "./RegisterDialog";
import { PatientForm } from "./PatientFields";

/** Search box text that looks like a phone number or a name, to prefill registration. */
const prefillFrom = (q: string): Partial<PatientForm> => {
    const s = q.trim();
    if (!s || /^p-?\d+$/i.test(s)) return {};
    const digits = s.replace(/[\s+-]/g, "");
    return /^\d+$/.test(digits) ? { mobile: digits.slice(-10) } : { name: s };
};

function PatientsInner() {
    const router = useRouter();
    const params = useSearchParams();
    const [q, setQ] = useState(params.get("q") || "");
    const [items, setItems] = useState<PatientSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [active, setActive] = useState(0);
    const [registering, setRegistering] = useState(params.get("new") === "1");
    const inputRef = useRef<HTMLInputElement>(null);
    const seq = useRef(0);

    // The header search sends ?q=; keep the box in step with it.
    useEffect(() => { setQ(params.get("q") || ""); }, [params]);

    const search = useCallback(async (text: string) => {
        const mine = ++seq.current;
        setLoading(true); setError("");
        try {
            const r = await api.get("/clinic/patients", { params: { q: text } });
            if (mine === seq.current) { setItems(r.data.items); setActive(0); }
        } catch (e) {
            if (mine === seq.current) setError(errMsg(e));
        } finally { if (mine === seq.current) setLoading(false); }
    }, []);

    useEffect(() => {
        const h = setTimeout(() => search(q), q ? 250 : 0);
        return () => clearTimeout(h);
    }, [q, search]);

    // N = new patient; / is handled by the layout's search box.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (registering || typingInField(e) || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === "n" || e.key === "N") { e.preventDefault(); setRegistering(true); }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [registering]);

    const open = (p: PatientSummary) => router.push(`/hospital/clinic/patients/${p.id}`);

    const onInputKey = (e: React.KeyboardEvent) => {
        if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
        else if (e.key === "Enter") {
            e.preventDefault();
            if (items[active]) open(items[active]);
            else if (q.trim() && !loading) setRegistering(true);
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="ui-title">{t("nav.patients")}</h1>
                    <p className="ui-subtitle">{t("patients.subtitle")}</p>
                </div>
                <button className="ui-btn-primary" onClick={() => setRegistering(true)}>
                    <Plus className="h-4 w-4" /> {t("patients.new")} <kbd className="rounded bg-blue-500 px-1.5 text-[11px]">N</kbd>
                </button>
            </div>

            <section className="ui-card overflow-hidden">
                <div className="relative border-b border-slate-100 p-3">
                    <Search className="pointer-events-none absolute left-6 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input ref={inputRef} autoFocus className="ui-input pl-9" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onInputKey}
                        placeholder={t("patients.searchHint")} aria-label={t("patients.searchHint")} />
                </div>
                {error && <p className="p-4 text-sm text-rose-600">{error}</p>}
                {loading && items.length === 0 ? (
                    <p className="flex items-center gap-2 p-4 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> {t("common.loading")}</p>
                ) : items.length === 0 && !error ? (
                    <div className="ui-empty m-4">
                        <p>{q ? t("patients.noMatch", { q }) : t("patients.none")}</p>
                        <button className="ui-btn-primary mt-3" onClick={() => setRegistering(true)}><Plus className="h-4 w-4" /> {q ? t("patients.registerThis") : t("patients.new")}</button>
                    </div>
                ) : (
                    <ul className="divide-y divide-slate-100" role="listbox" aria-label={t("nav.patients")}>
                        {!q && <li className="bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500">{t("patients.recent")}</li>}
                        {items.map((p, i) => (
                            <li key={p.id} role="option" aria-selected={i === active}>
                                <button className={`flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-blue-50/60 ${i === active ? "bg-blue-50" : ""}`}
                                    onClick={() => open(p)} onMouseEnter={() => setActive(i)}>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold text-slate-900">{p.name}</span>
                                        <span className="block truncate text-xs text-slate-500">{ageSex(p)}{p.mobile ? ` · ${p.mobile}` : ""}</span>
                                    </span>
                                    <span className="hidden text-right text-xs text-slate-500 sm:block">
                                        {p.lastVisitAt ? `${t("patient.lastVisit")} ${fmtDate(p.lastVisitAt)}` : t("patient.noVisits")}
                                    </span>
                                    <span className="ui-badge border-slate-200 bg-slate-50 text-slate-600">{p.code}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <p className="text-xs text-slate-400">{t("patients.keys")}</p>

            {registering && <RegisterDialog prefill={prefillFrom(q)} onClose={() => { setRegistering(false); inputRef.current?.focus(); }} />}
        </div>
    );
}

export default function PatientsPage() {
    return <Suspense fallback={null}><PatientsInner /></Suspense>;
}
