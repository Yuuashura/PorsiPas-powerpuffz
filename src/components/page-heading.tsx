import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BreadShelf } from "./bread-doodles";

/** `back` leads to the list this page was opened from. It stands above the title, where people look for a way back first. */
export function PageHeading({ title, description, back, actions }: {
  title: string; description: string; back?: { to: string; label: string }; actions?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        {back && <Link className="page-heading__back" to={back.to}><span aria-hidden="true">←</span><span>{back.label}</span></Link>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <BreadShelf />
      {actions}
    </header>
  );
}
