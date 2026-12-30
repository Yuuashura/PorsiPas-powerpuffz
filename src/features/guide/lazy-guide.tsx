import { lazy } from "react";
import type { GuideContent } from "./guide-content";

/** The guide is long, so it is only downloaded by someone who opens it. */
export function lazyGuide(load: () => Promise<GuideContent>) {
  return lazy(async () => {
    const [{ GuidePage }, guide] = await Promise.all([import("./guide-page"), load()]);
    return { default: () => <GuidePage guide={guide} /> };
  });
}
