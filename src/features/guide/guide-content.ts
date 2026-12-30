/** A name on the screen or in the shop, and what it means. */
export type GuideEntry = { name: string; text: string };
/** `rule` says whether the field is required and what it accepts. */
export type GuideField = GuideEntry & { rule: string };

export type GuideTopic = {
  /** Also the anchor in the address. A page uses the first part of its own path, so its Panduan button opens the right topic. */
  id: string;
  label: string;
  /** The page this topic is about. Left out when nobody can open it from inside the workspace. */
  path?: string;
  purpose: string;
  before?: readonly string[];
  steps?: readonly string[];
  fields?: readonly GuideField[];
  buttons?: readonly GuideEntry[];
  /** Numbers, columns and states the page shows. */
  readings?: readonly GuideEntry[];
  notes?: readonly string[];
};

/** The anchor of a page topic is the path of that page, because the Panduan button of a page links to it. */
export const pageTopic = ({ path, label }: { path: string; label: string }) => ({ id: path.slice(1), path, label });

export type GuideSection = { id: string; title: string; intro: string; topics: readonly GuideTopic[] };
export type GuideTermGroup = { title: string; terms: readonly GuideEntry[] };
export type GuideQuestion = { question: string; answer: string };

export type GuideContent = {
  description: string;
  start: { intro: readonly string[]; firstDay: readonly string[]; everyDay: readonly string[] };
  termGroups: readonly GuideTermGroup[];
  sections: readonly GuideSection[];
  example: { title: string; steps: readonly string[] };
  questions: readonly GuideQuestion[];
};
