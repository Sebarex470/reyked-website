import "server-only";
import { cache } from "react";
import { P } from "@/data/productos";
import { stockActual, type MovimientoStock } from "@/lib/gestion-cami";
import { getStore, StoreNoConfigurado, type Store } from "./store";

export interface HojaInventario { id: string; gid: string }
type FilaHoja = { cantidad: number; creado: string };
interface SyncHoja extends HojaInventario {
  intento: number;
  ultimaSync?: string;
  filas: Record<string, FilaHoja>;
  valores: Record<string, number>;
  error?: string;
}
const coleccion = "inventario-google";
const llave = "hoja";
const intervalo = 30_000;
const skus = new Map(P.map(p => [p.code.toUpperCase(), p.id]));

export function urlHoja({ id, gid }: HojaInventario) {
  return `https://docs.google.com/spreadsheets/d/${id}/edit#gid=${gid}`;
}

export function leerUrlHoja(valor: unknown): HojaInventario | null {
  if (typeof valor !== "string") return null;
  try {
    const url = new URL(valor.trim());
    const id = url.pathname.match(/^\/spreadsheets\/d\/([\w-]{15,150})(?:\/edit)?\/?$/)?.[1];
    const gid = new URLSearchParams(url.hash.slice(1)).get("gid") ?? url.searchParams.get("gid") ?? "0";
    return url.origin === "https://docs.google.com" && id && /^\d{1,12}$/.test(gid) ? { id, gid } : null;
  } catch { return null; }
}

export function leerStockCsv(csv: string) {
  if (csv.length > 400_000) throw new Error("La hoja supera el tamaño admitido.");
  const lineas = Array.from(csv.replace(/^\uFEFF/, "").matchAll(/("(?:[^"]|"")*"|[^,\r\n]*)(,|\r?\n|$)/g));
  const filas: string[][] = [[]];
  for (const [, valor, separador] of lineas) {
    filas.at(-1)!.push((valor.startsWith('"') ? valor.slice(1, -1).replace(/""/g, '"') : valor).trim());
    if (separador !== ",") filas.push([]);
  }
  const cabecera = filas.findIndex(f => f.includes("SKU") && f.includes("Stock"));
  if (cabecera < 0) throw new Error("La hoja necesita las columnas SKU y Stock.");
  const iSku = filas[cabecera].indexOf("SKU"), iStock = filas[cabecera].indexOf("Stock");
  const resultado: Record<string, number> = {};
  const vistos = new Set<string>();
  for (const fila of filas.slice(cabecera + 1)) {
    const codigo = fila[iSku]?.toUpperCase();
    if (!codigo) continue;
    const id = skus.get(codigo);
    if (!id) throw new Error(`SKU desconocido: ${codigo.slice(0, 30)}.`);
    if (vistos.has(id)) throw new Error(`SKU repetido: ${codigo}.`);
    vistos.add(id);
    const cantidad = fila[iStock] ?? "";
    if (!cantidad) continue;
    if (!/^\d{1,7}$/.test(cantidad) || Number(cantidad) > 1_000_000) throw new Error(`Stock inválido para ${codigo}.`);
    resultado[id] = Number(cantidad);
  }
  return resultado;
}

async function descargar(hoja: HojaInventario) {
  const url = `https://docs.google.com/spreadsheets/d/${hoja.id}/export?format=csv&gid=${hoja.gid}`;
  const resp = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(3500) });
  if (!resp.ok || !resp.headers.get("content-type")?.includes("text/csv")) {
    throw new Error("No se pudo leer la hoja pública. Configura «Cualquier persona con el enlace» como lector.");
  }
  return leerStockCsv(await resp.text());
}
const hojaReyked: HojaInventario = {
  id: "1mf1UYM16wCdTxPbbpVogqLieDmuz6AJBxA4KiLwt3jU",
  gid: "585945402",
};

export async function hojaConfigurada(st: Store): Promise<SyncHoja | null> {
  const configurada = await st.get<SyncHoja>(coleccion, llave);
  if (configurada) return configurada;
  return process.env.VERCEL_ENV === "production"
    ? { ...hojaReyked, intento: 0, filas: {}, valores: {} }
    : null;
}

function prepararSync(hoja: HojaInventario, anterior: SyncHoja | null, valores: Record<string, number>, ahora: number): SyncHoja {
  const creado = new Date(ahora).toISOString();
  const filas = { ...anterior?.filas };
  for (const [id, cantidad] of Object.entries(valores)) {
    if (anterior?.valores[id] !== cantidad) filas[id] = { cantidad, creado };
  }
  return { ...hoja, intento: ahora, ultimaSync: creado, filas, valores };
}

export async function configurarHoja(st: Store, hoja: HojaInventario) {
  const valores = await descargar(hoja);
  const actual = await hojaConfigurada(st);
  const mismoOrigen = actual?.id === hoja.id && actual.gid === hoja.gid;
  // Una hoja nueva conserva los conteos ya aplicados, aunque las celdas iniciales estén vacías.
  const anterior = mismoOrigen ? actual : actual && { ...actual, valores: {} };
  await st.put(coleccion, llave, prepararSync(hoja, anterior, valores, Date.now()));
}

export async function sincronizarHoja(st: Store) {
  const actual = await hojaConfigurada(st);
  if (!actual || Date.now() - actual.intento < intervalo) return actual;
  if (!(await st.putIfAbsent("gestion-cami-bloqueo", "inventario-google", true))) return actual;
  try {
    const reciente = await hojaConfigurada(st);
    if (!reciente || Date.now() - reciente.intento < intervalo) return reciente;
    let siguiente: SyncHoja;
    try {
      const valores = await descargar(reciente);
      siguiente = prepararSync(reciente, reciente, valores, Date.now());
    } catch (error) {
      siguiente = { ...reciente, intento: Date.now(), error: error instanceof Error ? error.message : "Google Sheets no está disponible." };
    }
    await st.put(coleccion, llave, siguiente);
    return siguiente;
  } finally {
    await st.del("gestion-cami-bloqueo", "inventario-google");
  }
}

export function cantidadesInventario(movimientos: MovimientoStock[], hoja: SyncHoja | null) {
  const porSku = new Map<string, MovimientoStock[]>();
  for (const m of movimientos) {
    const lista = porSku.get(m.sku);
    if (lista) lista.push(m);
    else porSku.set(m.sku, [m]);
  }
  return Object.fromEntries(P.map(p => {
    const conteo = hoja?.filas[p.id];
    const lista = porSku.get(p.id) ?? [];
    return [p.id, stockActual(conteo?.cantidad ?? p.stock, conteo ? lista.filter(m => m.creado > conteo.creado) : lista)];
  }));
}

export const inventarioPublico = cache(async () => {
  try {
    const st = getStore();
    const [movimientos, hoja] = await Promise.all([st.list<MovimientoStock>("gestion-cami-stock"), sincronizarHoja(st)]);
    return cantidadesInventario(movimientos, hoja);
  } catch (error) {
    if (error instanceof StoreNoConfigurado) return {};
    throw error;
  }
});
