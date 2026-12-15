import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { type Lectura, type VinculoLector } from "@/lib/codigo-producto";
import { getStore } from "./store";

const DURACION = 15 * 60;
const hash = (valor: string) => createHash("sha256").update(valor).digest("base64url");
const claveSesion = (id: string) => "lector:" + id;
const claveLectura = (id: string) => "lectura:" + id;

type Sesion = { admin: string; celular: string; expira: number };

export const idLectorValido = (id: unknown): id is string =>
  typeof id === "string" && /^[\w-]{22}$/.test(id);

export async function crearVinculo(cookie: string): Promise<VinculoLector> {
  const id = randomBytes(16).toString("base64url");
  const secreto = randomBytes(16).toString("base64url");
  const expira = Date.now() + DURACION * 1000;
  const sesion: Sesion = { admin: hash(cookie), celular: hash(secreto), expira };
  await getStore().temporal.put(claveSesion(id), sesion, DURACION);
  return { id, token: id + "." + secreto, expira };
}

export async function leerVinculo(id: string, cookie: string) {
  const sesion = await getStore().temporal.get<Sesion>(claveSesion(id));
  return sesion && sesion.expira > Date.now() && sesion.admin === hash(cookie) ? sesion : null;
}

export async function desconectarLector(id: string) {
  const temporal = getStore().temporal;
  await temporal.del(claveSesion(id));
  await temporal.del(claveLectura(id));
}

export const ultimaLectura = (id: string) => getStore().temporal.get<Lectura>(claveLectura(id));

export async function transmitirLectura(token: unknown, lectura?: Lectura) {
  if (typeof token !== "string" || token.length !== 45) return false;
  const [id, secreto] = token.split(".");
  if (!idLectorValido(id) || !idLectorValido(secreto)) return false;

  const temporal = getStore().temporal;
  const sesion = await temporal.get<Sesion>(claveSesion(id));
  if (!sesion || sesion.celular !== hash(secreto)) return false;
  const restante = Math.ceil((sesion.expira - Date.now()) / 1000);
  if (restante <= 0) return false;

  if (lectura) await temporal.put(claveLectura(id), lectura, restante);
  return true;
}
