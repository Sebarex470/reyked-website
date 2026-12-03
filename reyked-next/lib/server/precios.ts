import "server-only";
import { cache } from "react";
import { getStore, StoreNoConfigurado } from "./store";

export async function preciosGuardados(): Promise<Record<string, number>> {
  const filas = await getStore().list<{ id: string; precio: number }>("precios-venta");
  return Object.fromEntries(filas.map(({ id, precio }) => [id, precio]));
}

/** Si aún no se conectó Redis, la tienda puede mostrar el catálogo importado. */
export const preciosPublicos = cache(async () => {
  try {
    return await preciosGuardados();
  } catch (error) {
    if (error instanceof StoreNoConfigurado) return {};
    throw error;
  }
});
