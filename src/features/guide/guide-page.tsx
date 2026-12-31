import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { PageHeading } from "../../components/page-heading";
import { SearchField, useSearchText } from "../../components/search-field";
import type { GuideContent, GuideQuestion, GuideTermGroup } from "./guide-content";
import { searchGuide } from "./guide-search";
import { GuideDefinitions, GuideSteps, GuideTopicDetails } from "./guide-topic";
import "./guide.css";

/** Opens the topic named in the address, so the Panduan button of a page leads straight to its own explanation. */
function useLinkedTopic() {
  const { hash } = useLocation();
  useEffect(() => {
    const target = document.getElementById(hash.slice(1));
    if (target instanceof HTMLDetailsElement) target.open = true;
    target?.scrollIntoView();
  }, [hash]);
}

function GuidePart({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="panel guide-section" aria-labelledby={id}>
      <h2 id={id} tabIndex={-1}>{title}</h2>
      {children}
    </section>
  );
}

function StartPart({ intro, firstDay, everyDay }: GuideContent["start"]) {
  return (
    <>
      {intro.map((text) => <p key={text}>{text}</p>)}
      <h3>Hari pertama</h3>
      <GuideSteps steps={firstDay} />
      <h3>Setiap hari</h3>
      <GuideSteps steps={everyDay} />
      <h3>Cara memakai panduan ini</h3>
      <p>Setiap halaman punya bagiannya sendiri: langkah, arti setiap isian, tombol, dan angka yang tampil. Ketik kata yang ingin
        kamu ketahui di Cari di panduan. Tombol Panduan di bagian atas layar, atau di Menu pada HP, membuka penjelasan halaman yang sedang kamu lihat.</p>
    </>
  );
}

function TermsPart({ groups }: { groups: readonly GuideTermGroup[] }) {
  return groups.map(({ title, terms }) => <div key={title}><h3>{title}</h3><GuideDefinitions entries={terms} /></div>);
}

function QuestionsPart({ questions, open }: { questions: readonly GuideQuestion[]; open: boolean }) {
  return (
    <div className="guide-entries">
      {questions.map(({ question, answer }) => (
        <details className="animated-details" key={question} open={open}>
          <summary>{question}</summary>
          <div className="guide-entry"><p>{answer}</p></div>
        </details>
      ))}
    </div>
  );
}

/** While someone searches, only what fits stays, and it stands open. */
function guideParts(guide: GuideContent, query: string) {
  const { termGroups, sections, questions } = searchGuide(guide, query);
  const searching = query !== "";
  const parts: { id: string; title: string; content: ReactNode }[] = sections.map(({ id, title, intro, topics }) => ({
    id, title, content: <>
      <p>{intro}</p>
      <div className="guide-entries">{topics.map((topic) => <GuideTopicDetails key={topic.id} topic={topic} open={searching} />)}</div>
    </>,
  }));
  if (termGroups.length) parts.unshift({ id: "istilah", title: "Arti istilah", content: <TermsPart groups={termGroups} /> });
  if (!searching) {
    parts.unshift({ id: "mulai", title: "Mulai dari sini", content: <StartPart {...guide.start} /> });
    parts.push({ id: "contoh", title: "Contoh satu hari", content: <><h3>{guide.example.title}</h3><GuideSteps steps={guide.example.steps} /></> });
  }
  if (questions.length) parts.push({ id: "bantuan", title: "Jika ada kendala", content: <QuestionsPart questions={questions} open={searching} /> });
  return parts;
}

export function GuidePage({ guide }: { guide: GuideContent }) {
  const parts = guideParts(guide, useSearchText());
  useLinkedTopic();
  return (
    <>
      <PageHeading title="Panduan PorsiPas" description={guide.description} />
      <div className="guide-layout">
        <div className="panel guide-index">
          <SearchField label="Cari di panduan" placeholder="Misalnya WMA" />
          <nav aria-label="Daftar isi panduan">
            <ul>{parts.map(({ id, title }) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}</ul>
          </nav>
        </div>
        <div className="guide-sections">
          {parts.map(({ id, title, content }) => <GuidePart key={id} id={id} title={title}>{content}</GuidePart>)}
          {parts.length === 0 && <p className="panel" role="status">Tidak ada penjelasan yang cocok. Coba kata lain, misalnya loyang atau stok.</p>}
        </div>
      </div>
    </>
  );
}
