import { P } from "@/data/productos";

const porSku = new Map(P.map(p => [p.code.trim().toUpperCase(), p]));

export function normalizarCodigo(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const codigo = valor.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9 ./_-]{0,63}$/.test(codigo) ? codigo : null;
}

export function productoPorSku(codigo: string) {
  return porSku.get(codigo);
}

export type Lectura = { id: string; codigo: string };
export type VinculoLector = { id: string; token: string; expira: number };
