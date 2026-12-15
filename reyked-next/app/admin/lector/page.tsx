import type { Metadata } from "next";
import { LectorCelular } from "./LectorCelular";

export const metadata: Metadata = {
  title: "Lector de SKU",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function PaginaLector() {
  return <LectorCelular />;
}
