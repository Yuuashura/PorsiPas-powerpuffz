import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { OperationMode } from "../../../shared/workspace";
import { PageHeading } from "../../components/page-heading";
import type { GuideContent, GuideTopic } from "./guide-content";
import { planningGuide } from "./planning-guide";
import { shiftGuide } from "./shift-guide";
import "./guide.css";

const guideByMode: Record<OperationMode, GuideContent> = { planning: planningGuide, shift: shiftGuide };

const sections = {
  start: { id: "mulai", title: "Mulai dari sini" },
  setup: { id: "persiapan", title: "Siapkan bakery" },
  operations: { id: "operasional", title: "Jalankan hari ini" },
  followUp: { id: "olahan-laporan", title: "Olahan dan laporan" },
  example: { id: "contoh", title: "Contoh penggunaan" },
  help: { id: "bantuan", title: "Jika ada kendala" },
};

function GuideSection({ section, children }: { section: { id: string; title: string }; children: ReactNode }) {
  const { id, title } = section;
  return (
    <section className="panel guide-section" aria-labelledby={id}>
      <h2 id={id} tabIndex={-1}>{title}</h2>
      {children}
    </section>
  );
}

function GuideSteps({ steps }: { steps: readonly string[] }) {
  return <ol className="guide-steps">{steps.map((step) => <li key={step}>{step}</li>)}</ol>;
}

function GuideTopics({ topics }: { topics: readonly GuideTopic[] }) {
  return (
    <div className="guide-entries">
      {topics.map(({ path, label, when, steps, result }) => (
        <details className="animated-details" key={path}>
          <summary>{label}</summary>
          <div className="guide-entry">
            <p>{when}</p>
            <GuideSteps steps={steps} />
            <p><strong>Setelah disimpan.</strong> {result}</p>
            <Link className="button button--outline" to={path}>Buka menu {label}</Link>
          </div>
        </details>
      ))}
    </div>
  );
}

export function GuidePage({ mode }: { mode: OperationMode }) {
  const guide = guideByMode[mode];
  return (
    <>
      <PageHeading title="Panduan PorsiPas" description={guide.description} />
      <div className="guide-layout">
        <nav className="panel guide-index" aria-label="Daftar isi panduan">
          <h2>Daftar isi</h2>
          <ul>{Object.values(sections).map(({ id, title }) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}</ul>
        </nav>
        <div className="guide-sections">
          <GuideSection section={sections.start}>
            <p>{guide.start}</p>
            <p>{guide.dailyFlow}</p>
            <Link className="button button--outline" to="/">Buka dasbor</Link>
          </GuideSection>
          <GuideSection section={sections.setup}><GuideTopics topics={guide.setup} /></GuideSection>
          <GuideSection section={sections.operations}><GuideTopics topics={guide.operations} /></GuideSection>
          <GuideSection section={sections.followUp}><GuideTopics topics={guide.followUp} /></GuideSection>
          <GuideSection section={sections.example}>
            <h3>{guide.example.title}</h3>
            <GuideSteps steps={guide.example.steps} />
          </GuideSection>
          <GuideSection section={sections.help}>
            <div className="guide-entries">
              {guide.questions.map(({ question, answer }) => (
                <details className="animated-details" key={question}>
                  <summary>{question}</summary>
                  <div className="guide-entry"><p>{answer}</p></div>
                </details>
              ))}
            </div>
          </GuideSection>
        </div>
      </div>
    </>
  );
}
