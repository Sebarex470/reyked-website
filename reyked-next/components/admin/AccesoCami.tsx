"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

export function AccesoCami() {
  const [activa, setActiva] = useState<boolean | null>(null);
  const [clave, setClave] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [guardada, setGuardada] = useState(false);
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    api<{ activa: boolean }>("acceso-cami").then((respuesta) => setActiva(respuesta.activa))
      .catch((error: Error) => setMensaje(error.message));
  }, []);

  function generar() {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const nueva = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
    setClave(nueva);
    setGuardada(false);
    setMensaje("");
  }

  async function activar() {
    setGuardando(true);
    setMensaje("");
    try {
      await api("acceso-cami", "POST", { password: clave, renovar: activa === true });
      setActiva(true);
      setGuardada(true);
      setMensaje("El acceso de Cami está activo. Puedes copiar la contraseña ahora.");
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo guardar el acceso.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="panel pad stack">
      <h2>Acceso de Cami</h2>
      <p>Usuario <strong>cami</strong>. La cuenta tiene acceso a las funciones de administración de Reyked.</p>
      {activa !== null && !clave && (
        <div className="btnrow"><button className="btn primary" onClick={generar}>{activa ? "Preparar contraseña nueva" : "Generar contraseña"}</button></div>
      )}
      {clave && (
        <>
          <label className="f">Contraseña de Cami <input value={clave} readOnly onFocus={(e) => e.target.select()} /></label>
          {!guardada && activa && <p className="fine">Al guardar la contraseña nueva se cierran las sesiones abiertas de Cami.</p>}
          <div className="btnrow">
            {!guardada && (
              <button className="btn primary" disabled={guardando} onClick={activar}>
                {guardando ? "Guardando…" : activa ? "Renovar acceso" : "Activar acceso"}
              </button>
            )}
            <button className="btn" disabled={guardando} onClick={async () => {
              try {
                await navigator.clipboard.writeText(clave);
                setMensaje("Contraseña copiada.");
              } catch {
                setMensaje("Selecciona la contraseña y cópiala desde el campo.");
              }
            }}>Copiar contraseña</button>
          </div>
        </>
      )}
      <p role="status">{mensaje}</p>
    </section>
  );
}
