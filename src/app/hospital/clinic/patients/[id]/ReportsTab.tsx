"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ExternalLink, FileText, Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/i18n";
import { useCan } from "../../ClinicContext";
import { PatientFull, errMsg, fmtDateTime } from "../shared";

interface Report { id: string; title: string; mime: string; bytes: number; visitId: string | null; createdAt: string }

/** The server takes up to 4 MB per file (hosting limit). */
const MAX_BYTES = 4 * 1024 * 1024;

const loadImage = (file: File) => new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src = url;
});

/**
 * Phone photos of reports are often 5-12 MB. Shrink them in the browser to a
 * JPEG of at most 2000 px (still easy to read) so they fit the upload limit
 * and upload quickly on a clinic connection.
 */
const shrinkPhoto = async (file: File): Promise<File> => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1024 * 1024) return file;
    const img = await loadImage(file);
    for (const [maxSide, quality] of [[2000, 0.85], [1600, 0.8], [1280, 0.75]] as const) {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
        if (blob && blob.size <= MAX_BYTES) return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    }
    return file;
};

const sizeLabel = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function ReportsTab({ patient, onChanged }: { patient: PatientFull; onChanged: () => void }) {
    const can = useCan();
    const [items, setItems] = useState<Report[]>([]);
    const [canOpen, setCanOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [title, setTitle] = useState("");
    const [busy, setBusy] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);
    const cameraRef = useRef<HTMLInputElement>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const r = await api.get(`/clinic/patients/${patient.id}/files`);
            setItems(r.data.items); setCanOpen(r.data.canOpen);
        } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
    }, [patient.id]);

    useEffect(() => { load(); }, [load]);

    const upload = async (picked: File | undefined) => {
        if (!picked) return;
        setError(""); setBusy(true);
        try {
            const file = await shrinkPhoto(picked);
            if (file.size > MAX_BYTES) { setError(t("reports.tooLarge")); return; }
            const form = new FormData();
            form.append("file", file);
            form.append("title", title.trim() || picked.name.replace(/\.\w+$/, ""));
            await api.post(`/clinic/patients/${patient.id}/files`, form, { headers: { "Content-Type": "multipart/form-data" }, timeout: 120000 });
            setTitle("");
            await load(); onChanged();
        } catch (e) { setError(errMsg(e)); } finally {
            setBusy(false);
            if (fileRef.current) fileRef.current.value = "";
            if (cameraRef.current) cameraRef.current.value = "";
        }
    };

    const open = async (f: Report) => {
        // Open the tab first so the browser doesn't block it as a pop-up.
        const win = window.open("", "_blank");
        try {
            const r = await api.get(`/clinic/files/${f.id}/url`);
            if (win) { win.opener = null; win.location.href = r.data.url; } else window.location.href = r.data.url;
        } catch (e) { win?.close(); setError(errMsg(e)); }
    };

    const remove = async (f: Report) => {
        if (!window.confirm(t("reports.removeConfirm", { title: f.title }))) return;
        try { await api.delete(`/clinic/files/${f.id}`); await load(); onChanged(); } catch (e) { setError(errMsg(e)); }
    };

    const canUpload = can("patientDemographics", "clinicalWrite");

    return (
        <div className="space-y-3">
            {canUpload && (
                <section className="ui-card space-y-3 p-4">
                    <div className="flex flex-wrap items-end gap-2">
                        <label className="block min-w-[200px] flex-1">
                            <span className="ui-label">{t("reports.title")}</span>
                            <input className="ui-input" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("reports.titleHint")} />
                        </label>
                        <button type="button" className="ui-btn-primary" disabled={busy} onClick={() => fileRef.current?.click()}>
                            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {t("reports.choose")}
                        </button>
                        <button type="button" className="ui-btn-secondary" disabled={busy} onClick={() => cameraRef.current?.click()}>
                            <Camera className="h-4 w-4" /> {t("reports.photo")}
                        </button>
                    </div>
                    <input ref={fileRef} type="file" hidden accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => upload(e.target.files?.[0])} />
                    <input ref={cameraRef} type="file" hidden accept="image/*" capture="environment" onChange={(e) => upload(e.target.files?.[0])} />
                    <p className="ui-hint">{t("reports.hint")}</p>
                </section>
            )}
            {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
            {loading ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : items.length === 0 ? (
                <div className="ui-empty">{t("reports.none")}</div>
            ) : (
                <ul className="ui-card divide-y divide-slate-100">
                    {items.map((f) => (
                        <li key={f.id} className="flex items-center gap-3 px-4 py-3">
                            {f.mime === "application/pdf" ? <FileText className="h-5 w-5 text-rose-500" /> : <ImageIcon className="h-5 w-5 text-blue-500" />}
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-slate-900">{f.title}</p>
                                <p className="text-xs text-slate-500">{fmtDateTime(f.createdAt)} · {sizeLabel(f.bytes)}</p>
                            </div>
                            {canOpen && <button className="ui-btn-secondary ui-btn-sm" onClick={() => open(f)}><ExternalLink className="h-3.5 w-3.5" /> {t("reports.open")}</button>}
                            {canUpload && <button className="ui-btn-soft ui-btn-sm text-rose-600" onClick={() => remove(f)} aria-label={t("common.remove")}><Trash2 className="h-3.5 w-3.5" /></button>}
                        </li>
                    ))}
                </ul>
            )}
            {!canOpen && items.length > 0 && <p className="text-xs text-slate-400">{t("reports.doctorsOnly")}</p>}
        </div>
    );
}
