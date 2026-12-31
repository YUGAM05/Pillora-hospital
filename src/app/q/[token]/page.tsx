"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { t } from "@/i18n";

/** Waiting-room TV: who is with each doctor and who is next. First name + initial only. */
const BASE = String(api.defaults.baseURL || "").replace(/\/$/, "");
const POLL_MS = 10000;

interface Entry { token: number | null; name: string }
interface Feed { clinic: string; doctors: { doctor: string; now: Entry[]; next: Entry[] }[] }

export default function QueueScreen({ params }: { params: { token: string } }) {
    const [feed, setFeed] = useState<Feed | null>(null);
    const [gone, setGone] = useState(false);
    const [offline, setOffline] = useState(false);
    const [clock, setClock] = useState("");

    useEffect(() => {
        let stop = false;
        const load = async () => {
            try {
                const r = await fetch(`${BASE}/clinic-public/queue/${encodeURIComponent(params.token)}`, { cache: "no-store" });
                if (stop) return;
                if (r.status === 404) { setGone(true); return; }
                if (!r.ok) { setOffline(true); return; }
                setFeed(await r.json()); setOffline(false); setGone(false);
            } catch { if (!stop) setOffline(true); }
        };
        load();
        const id = setInterval(load, POLL_MS);
        return () => { stop = true; clearInterval(id); };
    }, [params.token]);

    useEffect(() => {
        const tick = () => setClock(new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }));
        tick();
        const id = setInterval(tick, 15000);
        return () => clearInterval(id);
    }, []);

    const label = (e: Entry) => (e.token ? `${e.token}` : "–");

    return (
        <div className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-slate-950 text-white">
            <header className="flex items-center justify-between border-b border-white/10 px-8 py-5">
                <h1 className="text-3xl font-semibold">{feed?.clinic || ""}</h1>
                <div className="flex items-center gap-4">
                    {offline && <span className="h-3 w-3 rounded-full bg-amber-400" title={t("tv.offline")} />}
                    <span className="text-3xl font-light tabular-nums">{clock}</span>
                </div>
            </header>
            {gone ? (
                <p className="m-auto text-2xl text-slate-300">{t("tv.invalid")}</p>
            ) : !feed ? null : feed.doctors.length === 0 ? (
                <p className="m-auto text-3xl text-slate-400">{t("tv.empty")}</p>
            ) : (
                <main className={`grid flex-1 gap-6 p-8 ${feed.doctors.length === 1 ? "grid-cols-1" : feed.doctors.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
                    {feed.doctors.map((d) => (
                        <section key={d.doctor} className="flex min-h-0 flex-col rounded-3xl bg-white/5 p-6">
                            <h2 className="text-2xl font-medium text-sky-300">{d.doctor}</h2>
                            <p className="mt-6 text-sm uppercase tracking-widest text-slate-400">{t("tv.now")}</p>
                            {d.now.length ? d.now.map((e, i) => (
                                <div key={i} className="mt-2 flex items-baseline gap-5">
                                    <span className="text-7xl font-bold tabular-nums text-emerald-400">{label(e)}</span>
                                    <span className="truncate text-3xl">{e.name}</span>
                                </div>
                            )) : <p className="mt-2 text-3xl text-slate-500">—</p>}
                            <p className="mt-8 text-sm uppercase tracking-widest text-slate-400">{t("tv.next")}</p>
                            <ul className="mt-2 space-y-2 overflow-hidden">
                                {d.next.map((e, i) => (
                                    <li key={i} className="flex items-baseline gap-4 text-2xl">
                                        <span className="w-16 font-semibold tabular-nums text-amber-300">{label(e)}</span>
                                        <span className="truncate text-slate-200">{e.name}</span>
                                    </li>
                                ))}
                                {d.next.length === 0 && <li className="text-2xl text-slate-500">—</li>}
                            </ul>
                        </section>
                    ))}
                </main>
            )}
        </div>
    );
}
