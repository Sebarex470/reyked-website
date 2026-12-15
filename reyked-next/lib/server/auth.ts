import "server-only";
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getStore, StoreNoConfigurado } from "./store";

export const COOKIE = "rk_admin";
const DURACION_MS = 8 * 3600_000;
const MAX_INTENTOS = 5;
const BLOQUEO_MS = 15 * 60_000;

const secret = () => {
  const s = process.env.SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
};
const digest = (s: string) => crypto.createHash("sha256").update(s).digest();
const firmar = (exp: string, s: string) => crypto.createHmac("sha256", s).update(exp).digest("base64url");

export const adminConfigurado = () => !!(process.env.ADMIN_PASSWORD && secret());

const cuentas = "cuentas-admin";
const usuarioCami = "cami";
const propietario = () => process.env.ADMIN_USER ?? "admin";

type CuentaCami = { sal: string; hash: string; version: string };
type Acceso = { rol: "propietario" } | { rol: "cami"; version: string };

export function crearToken(acceso: Acceso): string {
  const exp = String(Date.now() + DURACION_MS);
  const dato = acceso.rol === "propietario" ? exp : `${exp}.cami.${acceso.version}`;
  return `${dato}.${firmar(dato, secret()!)}`;
}

export async function sesionActual(req: NextRequest): Promise<Acceso | null> {
  const s = secret();
  const raw = req.cookies.get(COOKIE)?.value;
  if (!s || !raw) return null;
  const partes = raw.split(".");
  const sig = partes.pop()!;
  const [exp, rol, version] = partes;
  if (!exp || !/^\d+$/.test(exp) || !(Number(exp) > Date.now())) return null;
  const esperado = firmar(partes.join("."), s);
  if (!/^[A-Za-z0-9_-]{43}$/.test(sig) || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperado))) return null;
  if (partes.length === 1) return { rol: "propietario" };
  if (partes.length !== 3 || rol !== usuarioCami) return null;
  const cuenta = await getStore().get<CuentaCami>(cuentas, usuarioCami);
  return cuenta?.version === version && version ? { rol: "cami", version } : null;
}

function hashCami(pass: string, sal: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(pass, sal, 32, (error, hash) => error ? reject(error) : resolve(hash));
  });
}

export async function credencialesOk(user: unknown, pass: unknown): Promise<Acceso | null> {
  if (typeof user !== "string" || typeof pass !== "string" || user.length > 150 || pass.length > 1024) return null;
  if (crypto.timingSafeEqual(digest(user), digest(propietario()))) {
    return crypto.timingSafeEqual(digest(pass), digest(process.env.ADMIN_PASSWORD ?? "\0")) ? { rol: "propietario" } : null;
  }
  if (user !== usuarioCami) return null;
  const cuenta = await getStore().get<CuentaCami>(cuentas, usuarioCami);
  if (!cuenta) return null;
  const hash = await hashCami(pass, cuenta.sal);
  return crypto.timingSafeEqual(hash, Buffer.from(cuenta.hash, "hex"))
    ? { rol: "cami", version: cuenta.version } : null;
}

export const camiExiste = async () => Boolean(await getStore().get<CuentaCami>(cuentas, usuarioCami));

export async function habilitarCami(password: unknown, reemplazar: boolean) {
  if (propietario() === usuarioCami) return "El usuario cami ya corresponde a la cuenta principal.";
  if (typeof password !== "string" || !/^[A-Za-z0-9_-]{32}$/.test(password)) return "Genera una contraseña nueva en el panel.";
  const sal = crypto.randomBytes(16).toString("hex");
  const cuenta: CuentaCami = { sal, hash: (await hashCami(password, sal)).toString("hex"), version: crypto.randomUUID() };
  const st = getStore();
  if (reemplazar) {
    if (!(await camiExiste())) return "La cuenta de Cami todavía no existe.";
    await st.put(cuentas, usuarioCami, cuenta);
  } else if (!(await st.putIfAbsent(cuentas, usuarioCami, cuenta))) {
    return "Cami ya tiene un acceso. Usa la opción de renovar si necesita otro.";
  }
  return null;
}

export const ipDe = (req: NextRequest) => (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim().slice(0, 64);

interface Intentos { n: number; hasta: number }
export async function bloqueado(ip: string): Promise<boolean> {
  const r = await getStore().get<Intentos>("intentos", ip);
  return !!r && r.n >= MAX_INTENTOS && r.hasta > Date.now();
}
export async function registrarFallo(ip: string) {
  const st = getStore();
  const r = await st.get<Intentos>("intentos", ip);
  const vigente = r && r.hasta > Date.now();
  await st.put("intentos", ip, { n: (vigente ? r.n : 0) + 1, hasta: Date.now() + BLOQUEO_MS });
}
export const limpiarFallos = (ip: string) => getStore().del("intentos", ip);

type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response>;
type HandlerAutenticado<C> = (req: NextRequest, ctx: C, acceso: Acceso) => Promise<Response>;

/** Protege un endpoint del panel: sesión válida y, en cambios, cabecera anti-CSRF. */
export function admin<C = unknown>(fn: HandlerAutenticado<C>): Handler<C> {
  return async (req, ctx) => {
    if (!adminConfigurado()) return NextResponse.json({ error: "Administración no configurada." }, { status: 503 });
    try {
      const acceso = await sesionActual(req);
      if (!acceso) return NextResponse.json({ error: "No autenticado." }, { status: 401 });
      if (req.method !== "GET" && req.headers.get("x-requested-with") !== "reyked") {
        return NextResponse.json({ error: "Solicitud no permitida." }, { status: 403 });
      }
      return await fn(req, ctx, acceso);
    } catch (e) {
      if (e instanceof StoreNoConfigurado) return NextResponse.json({ error: e.message }, { status: 503 });
      console.error(e);
      return NextResponse.json({ error: "Error interno." }, { status: 500 });
    }
  };
}

export function adminPrincipal<C = unknown>(fn: Handler<C>): Handler<C> {
  return admin((req, ctx, acceso) => acceso.rol === "propietario"
    ? fn(req, ctx)
    : Promise.resolve(NextResponse.json({ error: "Disponible solo en la administración principal." }, { status: 403 })));
}
