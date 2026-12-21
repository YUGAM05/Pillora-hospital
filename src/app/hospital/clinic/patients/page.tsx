import { t } from "@/i18n";
import ComingSoon from "../ComingSoon";

export default function Page() {
    return <ComingSoon title={t("nav.patients")} module="Patients" />;
}
