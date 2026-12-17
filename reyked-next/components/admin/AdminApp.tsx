"use client";

import { Reposicion } from "./Reposicion";

import { useRouter } from "next/navigation";
import type { GestionCami } from "@/lib/gestion-cami";
import { Inventario, PanelCami } from "./PanelCami";
import { useCallback, useEffect, useState } from "react";
import type { DatosAdmin } from "@/lib/tipos";
import { api, NoAutenticado } from "./api";
import { Resumen } from "./Resumen";
import { Pedidos } from "./Pedidos";
import { Dinero } from "./Dinero";
import { Facturas } from "./Facturas";
import { Clientes } from "./Clientes";
import { Productos } from "./Productos";
import { AccesoCami } from "./AccesoCami";
import { Operacion } from "./Operacion";

const TABS = [
  ["resumen", "Resumen"],
  ["pedidos", "Pedidos"],
  ["dinero", "Dinero"],
  ["operacion", "Operación"],
  ["facturas", "Facturas"],
  ["clientes", "Clientes"],
  ["productos", "Productos"],
  ["inventario", "Inventario"],
  ["acceso", "Acceso de Cami"],
] as const;
type Tab = (typeof TABS)[number][0];

export interface VistaProps {
  datos: DatosAdmin;
  recargar: () => Promise<void>;
  avisar: (m: string) => void;
}

export function AdminApp({ espacioCami = false }: { espacioCami?: boolean }) {
  const router = useRouter();
  const [estado, setEstado] = useState<"cargando" | "fuera" | "dentro">("cargando");
  const [datos, setDatos] = useState<DatosAdmin | null>(null);
  const [tab, setTab] = useState<Tab>("resumen");
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");

  const recargar = useCallback(async () => {
    try {
      const nuevos = await api<DatosAdmin>("datos");
      if (!nuevos.puedeGestionarAcceso && !espacioCami) { router.replace("/admin/cami"); return; }
      setDatos(nuevos);
      setEstado("dentro");
      setError("");
    } catch (e) {
      if (e instanceof NoAutenticado) setEstado("fuera");
      else { setError(e instanceof Error ? e.message : "Error"); setEstado((s) => (s === "cargando" ? "fuera" : s)); }
    }
  }, [espacioCami, router]);

  useEffect(() => { void recargar(); }, [recargar]);

  const avisar = (m: string) => {
    setAviso(m);
    setTimeout(() => setAviso(""), 2500);
  };

  if (estado === "cargando") return <div className="adm-wrap"><p>Cargando…</p></div>;
  if (estado === "fuera") return <Login onOk={recargar} errorInicial={error} espacioCami={espacioCami} />;

  const props: VistaProps = { datos: datos!, recargar, avisar };
  async function salir() {
    await api("logout", "POST").catch(() => {});
    setDatos(null);
    setTab("resumen");
    setEstado("fuera");
  }
  if (espacioCami) return <PanelCami {...props} salir={salir} aviso={aviso} />;
  return (
    <div className="adm-wrap">
      <header className="adm-head">
        <div className="logo">REY<b>KED</b><small>Administración principal</small></div>
        <div className="btnrow">
          <a className="btn" href="/admin/cami">Espacio de Cami</a>
          <a className="btn" href="/">Ver tienda</a>
          <button className="btn" onClick={salir}>Cerrar sesión</button>
        </div>
      </header>
      <Reposicion datos={props.datos} />
      <nav className="adm-tabs" aria-label="Secciones">
        {TABS.filter(([id]) => id !== "acceso" || datos?.puedeGestionarAcceso).map(([k, n]) => (
          <button key={k} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}>{n}</button>
        ))}
      </nav>
      {error && <p className="err">{error}</p>}
      {tab === "resumen" && <Resumen {...props} />}
      {tab === "pedidos" && <Pedidos {...props} />}
      {tab === "dinero" && <Dinero {...props} />}
      {tab === "operacion" && <Operacion {...props} />}
      {tab === "facturas" && <Facturas {...props} />}
      {tab === "clientes" && <Clientes {...props} />}
      {tab === "productos" && <Productos {...props} />}
      {tab === "inventario" && <InventarioPrincipal avisar={avisar} recargar={recargar} />}
      {tab === "acceso" && datos?.puedeGestionarAcceso && <AccesoCami />}
      <div className={"toast" + (aviso ? " on" : "")} role="status" aria-live="polite">{aviso}</div>
    </div>
  );
}

function Login({ onOk, errorInicial, espacioCami }: { onOk: () => Promise<void>; errorInicial: string; espacioCami: boolean }) {
  const [err, setErr] = useState(errorInicial);
  const [busy, setBusy] = useState(false);
  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setErr("");
    try {
      await api("login", "POST", { user: f.get("user"), password: f.get("password") });
      await onOk();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="adm-login">
      <form className="box" onSubmit={enviar}>
        <div className="logo">REY<b>KED</b><small>{espacioCami ? "Administración de Cami" : "Administración principal"}</small></div>
        <h1>Iniciar sesión</h1>
        <label className="f">Usuario<input name="user" autoComplete="username" required /></label>
        <label className="f">Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>
        <div className="err" role="alert">{err}</div>
        <button className="btn primary" type="submit" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}

function InventarioPrincipal({ avisar, recargar }: Pick<VistaProps, "avisar" | "recargar">) {
  const [gestion, setGestion] = useState<GestionCami | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let vigente = true;
    api<GestionCami>("cami").then(datos => { if (vigente) setGestion(datos); })
      .catch(e => { if (vigente) setError(e.message); });
    return () => { vigente = false; };
  }, []);
  async function guardar(datos: object) {
    await api("cami", "POST", datos);
    setGestion(await api<GestionCami>("cami"));
    avisar("Movimiento guardado");
    await recargar();
  }
  return <section>
    <h2>Inventario</h2>
    {error && <p className="err" role="alert">{error}</p>}
    {gestion ? <Inventario gestion={gestion} guardar={guardar} principal /> : !error && <p>Cargando inventario…</p>}
  </section>;
}
