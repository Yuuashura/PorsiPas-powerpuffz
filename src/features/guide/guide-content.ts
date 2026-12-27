export type GuideTopic = {
  path: string;
  label: string;
  when: string;
  steps: readonly string[];
  result: string;
};

export type GuideContent = {
  description: string;
  start: string;
  dailyFlow: string;
  setup: readonly GuideTopic[];
  operations: readonly GuideTopic[];
  followUp: readonly GuideTopic[];
  example: { title: string; steps: readonly string[] };
  questions: readonly { question: string; answer: string }[];
};
