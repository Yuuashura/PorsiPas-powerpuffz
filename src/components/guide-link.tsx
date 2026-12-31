import { Link, useLocation } from "react-router-dom";
import { guideAnchor } from "../lib/guide-anchor";

const guidePath = "/panduan";

/** Opens beside the work in a new tab, because leaving a page drops what was typed there. The guide has an anchor for every page. */
export function GuideLink({ className }: { className?: string }) {
  const { pathname } = useLocation();
  const isOpen = pathname === guidePath;
  return (
    <Link className={className} to={isOpen ? guidePath : `${guidePath}#${guideAnchor(pathname)}`} target={isOpen ? undefined : "_blank"}
      aria-current={isOpen ? "page" : undefined}>
      Panduan{!isOpen && <span className="sr-only"> (tab baru)</span>}
    </Link>
  );
}
