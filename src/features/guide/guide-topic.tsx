import { Link } from "react-router-dom";
import type { GuideEntry, GuideTopic } from "./guide-content";

export function GuideSteps({ steps }: { steps: readonly string[] }) {
  return <ol className="guide-steps">{steps.map((step) => <li key={step}>{step}</li>)}</ol>;
}

export function GuideDefinitions({ entries }: { entries: readonly (GuideEntry & { rule?: string })[] }) {
  return (
    <dl className="guide-definitions">
      {entries.map(({ name, rule, text }) => (
        <div key={name}>
          <dt>{name}{rule && <small>{rule}</small>}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

function GuideNotes({ notes }: { notes: readonly string[] }) {
  return <ul className="guide-notes">{notes.map((note) => <li key={note}>{note}</li>)}</ul>;
}

/** Everything about one page: what it is for, how to use it, and what each field, button and number means. */
export function GuideTopicDetails({ topic, open }: { topic: GuideTopic; open: boolean }) {
  const { id, label, path, purpose, before, steps, fields, buttons, readings, notes } = topic;
  return (
    <details className="animated-details" id={id} open={open}>
      <summary>{label}</summary>
      <div className="guide-entry">
        <p>{purpose}</p>
        {before && <><h3>Sebelum mulai</h3><GuideNotes notes={before} /></>}
        {steps && <><h3>Langkah</h3><GuideSteps steps={steps} /></>}
        {fields && <><h3>Isian</h3><GuideDefinitions entries={fields} /></>}
        {buttons && <><h3>Tombol</h3><GuideDefinitions entries={buttons} /></>}
        {readings && <><h3>Yang tampil di layar</h3><GuideDefinitions entries={readings} /></>}
        {notes && <><h3>Perlu diingat</h3><GuideNotes notes={notes} /></>}
        {path && <Link className="button button--outline" to={path}>Buka {label}</Link>}
      </div>
    </details>
  );
}
