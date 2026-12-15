import { NextResponse } from "next/server";
import { admin, COOKIE } from "@/lib/server/auth";
import { crearVinculo, desconectarLector, idLectorValido, leerVinculo, ultimaLectura } from "@/lib/server/lector";

const opciones = { headers: { "Cache-Control": "private, no-store" } };

export const POST = admin(async req => {
  return NextResponse.json(await crearVinculo(req.cookies.get(COOKIE)!.value), opciones);
});

export const GET = admin(async req => {
  const id = req.nextUrl.searchParams.get("id");
  if (!idLectorValido(id)) return NextResponse.json({ error: "Vínculo inválido." }, { status: 400 });
  const sesion = await leerVinculo(id, req.cookies.get(COOKIE)!.value);
  const lectura = sesion ? await ultimaLectura(id) : null;
  return NextResponse.json({ activo: Boolean(sesion), lectura }, opciones);
});

export const DELETE = admin(async req => {
  const id = (await req.json().catch(() => null))?.id;
  if (!idLectorValido(id)) return NextResponse.json({ error: "Vínculo inválido." }, { status: 400 });
  if (await leerVinculo(id, req.cookies.get(COOKIE)!.value)) await desconectarLector(id);
  return NextResponse.json({ ok: true }, opciones);
});
