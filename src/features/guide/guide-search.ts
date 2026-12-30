import { matchesSearch } from "../../lib/search";
import type { GuideContent, GuideTopic } from "./guide-content";

function topicTexts({ label, purpose, before = [], steps = [], notes = [], fields = [], buttons = [], readings = [] }: GuideTopic) {
  const named = [...fields, ...buttons, ...readings].flatMap(({ name, text }) => [name, text]);
  return [label, purpose, ...before, ...steps, ...notes, ...named];
}

/** Keeps the words, topics and questions that contain everything that was typed. An empty search keeps them all. */
export function searchGuide({ termGroups, sections, questions }: GuideContent, query: string) {
  const fits = (...texts: string[]) => matchesSearch(query, ...texts);
  return {
    termGroups: termGroups.map((group) => ({ ...group, terms: group.terms.filter(({ name, text }) => fits(name, text)) }))
      .filter(({ terms }) => terms.length > 0),
    sections: sections.map((section) => ({ ...section, topics: section.topics.filter((topic) => fits(...topicTexts(topic))) }))
      .filter(({ topics }) => topics.length > 0),
    questions: questions.filter(({ question, answer }) => fits(question, answer)),
  };
}
