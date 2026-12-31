import { t } from "@/i18n";

export default function ComingSoon({ title, module }: { title: string; module: string }) {
    return (
        <section className="ui-card p-5">
            <h1 className="ui-title">{title}</h1>
            <div className="ui-empty mt-4">{t("clinic.comingSoon", { module })}</div>
        </section>
    );
}
