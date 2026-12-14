import "server-only";
import { randomUUID } from "node:crypto";
import { desglosarProductos } from "@/lib/iva";
import { fechaChile, fechaValida } from "@/lib/operacion";
import type { Documento, Pedido } from "@/lib/tipos";
import type { Store } from "./store";

const endpoint = "https://sistema.dtemite.cl/sistema/Backend/WsMaster/ApiIntegracionController.php/Api/Documento";
export const emisionesDte = "dtemite-emisiones";
export const bloqueosDte = "dtemite-bloqueos";

export function configuracionDte() {
  const env = process.env;
  if (env.DTEMITE_ACTIVO !== "1") return null;
  const { DTEMITE_SISTEMA: nombre, DTEMITE_RUT: rut, DTEMITE_USUARIO: usuario, DTEMITE_CLAVE_BASE64: clave } = env;
  const { DTEMITE_RAZON: RznSocEmisor, DTEMITE_GIRO: GiroEmisor, DTEMITE_DIRECCION: DirOrigen,
    DTEMITE_COMUNA: CmnaOrigen, DTEMITE_CIUDAD: CiudadOrigen } = env;
  if (!nombre || !rut || !usuario || !clave || !RznSocEmisor || !GiroEmisor || !DirOrigen || !CmnaOrigen || !CiudadOrigen) return null;
  return {
    Sistema: { nombre, rut, usuario, clave },
    Emisor: { RUTEmisor: rut, RznSocEmisor, GiroEmisor, DirOrigen, CmnaOrigen, CiudadOrigen },
  };
}

type Configuracion = NonNullable<ReturnType<typeof configuracionDte>>;
type TipoDte = "33" | "39";
export interface EmisionDte {
  id: string;
  uuid: string;
  tipo: TipoDte;
  fecha: string;
  folio?: string;
}

export function aplicarEmision(pedido: Pedido, emision: EmisionDte | undefined): Pedido {
  if (!emision) return pedido;
  const documento: Documento = {
    ...pedido.documento,
    dtemite: { uuid: emision.uuid, confirmado: Boolean(emision.folio) },
  };
  if (emision.folio) {
    documento.tipo = emision.tipo === "33" ? "factura" : "boleta";
    documento.estado = "Emitido";
    documento.numero = emision.folio;
    documento.fecha = emision.fecha;
    documento.url = `/api/admin/pedidos/${encodeURIComponent(pedido.id)}/dtemite/pdf`;
  }
  return { ...pedido, documento };
}

export async function pedidosConEmision(st: Store, pedidos: Pedido[]) {
  const emisiones = await st.list<EmisionDte>(emisionesDte);
  const porPedido = new Map(emisiones.map((emision) => [emision.id, emision]));
  return pedidos.map((pedido) => aplicarEmision(pedido, porPedido.get(pedido.id)));
}

const texto = (valor: unknown, largo: number) => typeof valor === "string" ? valor.trim().slice(0, largo) : "";

function rutValido(valor: unknown) {
  const rut = texto(valor, 20).toUpperCase().replace(/[.\s-]/g, "");
  if (!/^[1-9]\d{0,7}[\dK]$/.test(rut)) return "";
  const numero = rut.slice(0, -1);
  const suma = [...numero].reverse().reduce((n, digito, i) => n + Number(digito) * (2 + i % 6), 0);
  const digito = "0123456789K"[(11 - suma % 11) % 11];
  return digito === rut.slice(-1) ? `${numero}-${digito}` : "";
}

export function prepararDte(p: Pedido, datos: Record<string, unknown>, config: Configuracion) {
  if (p.estado === "Cancelado" || p.pago === "Reembolsado") return "El pedido está cancelado o reembolsado.";
  if (p.documento.tipo === "ninguno" || p.documento.estado !== "Por emitir" || p.documento.numero || p.documento.url) {
    return "El pedido debe estar por emitir y sin documento asociado.";
  }

  const tipo: TipoDte = p.documento.tipo === "factura" ? "33" : "39";
  const fecha = fechaChile();
  const credito = tipo === "33" && p.pago === "Pendiente" && p.estado !== "Pendiente";
  const vence = datos.vence;
  if (p.pago !== "Pagado" && !credito) return "Registra el cobro o confirma el pedido para emitir una factura a crédito.";
  if (credito && (!fechaValida(vence) || vence < fecha)) return "Ingresa una fecha de vencimiento válida para la factura a crédito.";

  const razon = texto(datos.razon, 100);
  const rut = rutValido(datos.rut);
  const giro = texto(datos.giro, 40);
  const direccion = texto(datos.direccion, 70);
  const comuna = texto(datos.comuna, 20);
  const ciudad = texto(datos.ciudad, 20);
  if (tipo === "33" && (!rut || !razon || !giro || !direccion || !comuna || !ciudad)) return "Completa los datos de facturación y verifica el RUT.";

  const { lineas, sub, iva, total } = desglosarProductos(p.items);
  if (!p.items.length || p.items.length > 60 || total <= 0 || p.sub !== sub || p.iva !== iva || p.total !== total) {
    return "Los importes del pedido no coinciden. Revisa el pedido antes de emitir.";
  }
  const emision: EmisionDte = { id: p.id, uuid: randomUUID(), tipo, fecha };
  return {
    emision,
    payload: {
      Sistema: config.Sistema,
      Documento: {
        Encabezado: {
          IdDoc: {
            TipoDTE: tipo, Folio: "0", FchEmis: fecha,
            ...(tipo === "33" ? { MntBruto: "2", FmaPago: credito ? "2" : "1" } : { IndServicio: "3" }),
            ...(credito ? { FchVenc: vence } : {}),
          },
          Emisor: { ...config.Emisor, UUID: emision.uuid },
          Receptor: tipo === "33"
            ? { RUTRecep: rut, RznSocRecep: razon, GiroRecep: giro, DirRecep: direccion, CmnaRecep: comuna, CiudadRecep: ciudad }
            : { RUTRecep: "66666666-6" },
          Totales: { MntNeto: String(sub), MntExe: "0", ...(tipo === "33" ? { TasaIVA: "19" } : {}), IVA: String(iva), MntTotal: String(total) },
        },
        Detalle: lineas.map((linea, i) => {
          const bruto = tipo === "39";
          return {
            NroLinDet: String(i + 1),
            NmbItem: linea.n.slice(0, 80),
            QtyItem: String(linea.q),
            PrcItem: bruto ? (linea.total / linea.q).toFixed(6) : String(linea.p),
            MontoItem: String(bruto ? linea.total : linea.neto),
          };
        }),
      },
    },
  };
}

async function llamarDte(path: "" | "/Pdf", cuerpo: object) {
  try {
    const res = await fetch(endpoint + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(cuerpo),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    return typeof json === "string" ? JSON.parse(json) as unknown : json;
  } catch {
    return null;
  }
}

function campo(respuesta: unknown, nombres: string[]): unknown {
  if (!respuesta || typeof respuesta !== "object" || Array.isArray(respuesta)) return undefined;
  const datos = respuesta as Record<string, unknown>;
  for (const [nombre, valor] of Object.entries(datos)) {
    if (nombres.includes(nombre.toLowerCase())) return valor;
  }
  const resultado = datos.data ?? datos.resultado ?? datos.documento ?? datos.Documento;
  if (!resultado || typeof resultado !== "object" || Array.isArray(resultado)) return undefined;
  return Object.entries(resultado).find(([nombre]) => nombres.includes(nombre.toLowerCase()))?.[1];
}

export async function enviarDte(preparado: Exclude<ReturnType<typeof prepararDte>, string>) {
  const respuesta = await llamarDte("", preparado.payload);
  const folio = String(campo(respuesta, ["folio", "foliodte", "folio_dte"]) ?? "");
  const tipo = String(campo(respuesta, ["tipo", "tipodte", "tipo_dte"]) ?? "");
  return /^[1-9]\d{0,9}$/.test(folio) && tipo === preparado.emision.tipo ? folio : null;
}

export async function pdfDte(config: Configuracion, emision: EmisionDte) {
  const respuesta = await llamarDte("/Pdf", { Sistema: config.Sistema, tipodte: emision.tipo, foliodte: emision.folio });
  const valor = campo(respuesta, ["pdf"]);
  if (typeof valor !== "string" || valor.length > 12_000_000) return null;
  const pdf = Buffer.from(valor, "base64");
  return pdf.subarray(0, 5).toString() === "%PDF-" ? new Uint8Array(pdf) : null;
}
