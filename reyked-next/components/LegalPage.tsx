import type { ReactNode } from "react";
import { Crumbs } from "./Crumbs";

export function LegalPage({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <article className="wrap page legal-page">
      <Crumbs items={[["Inicio", "/"], [title, null]]} />
      <h1>{title}</h1>
      {description && <p className="sub">{description}</p>}
      {children}
    </article>
  );
}
