import BackLink from "../../components/BackLink";
import { useT } from "../../i18n";

export function SubPage({ title, back, gate, children }) {
  const t = useT();
  return (
    <section className="stack-lg narrow-page" aria-label={t(title)}>
      <div className="sub-head">
        <BackLink to={back} always />
        <h1>{t(title)}</h1>
        {gate && <span className="pill pill-gate">{gate}</span>}
      </div>
      {children}
    </section>
  );
}
