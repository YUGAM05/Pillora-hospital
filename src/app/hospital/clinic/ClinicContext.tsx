"use client";

import { createContext, useContext } from "react";

export type ClinicPermission =
    | "patientDemographics" | "clinicalRead" | "clinicalWrite" | "vitalsWrite"
    | "prescriptionWrite" | "prescriptionRead" | "prescriptionDeliver" | "queue" | "schedules"
    | "billing" | "refunds" | "reports" | "templates" | "clinicSettings" | "auditView" | "dataRequests"
    | string;

export interface ClinicMe {
    hospital: { id: string; name: string };
    user: { id: string; name: string };
    role: "owner" | "administrator" | "receptionist" | "doctor" | "accounts";
    doctorId: string | null;
    permissions: ClinicPermission[];
    settings: { gstEnabled: boolean; defaultLanguage: string };
}

export const ClinicCtx = createContext<ClinicMe | null>(null);

/** The logged-in clinic user. Only use inside /hospital/clinic pages. */
export const useClinic = (): ClinicMe => {
    const me = useContext(ClinicCtx);
    if (!me) throw new Error("useClinic() outside the clinic layout");
    return me;
};

/** UI hint only; the server enforces every permission itself. */
export const useCan = () => {
    const me = useClinic();
    return (...perms: ClinicPermission[]) => perms.some((p) => me.permissions.includes(p));
};
