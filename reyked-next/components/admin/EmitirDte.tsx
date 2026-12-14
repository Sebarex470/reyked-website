"use client";

import { useRef, useState, type FormEvent } from "react";
import type { Pedido } from "@/lib/tipos";
import { api, clp, hoyChile } from "./api";
import type { VistaProps } from "./AdminApp";

export function EmitirDte({ pedido, avisar, recargar }: { pedido: Pedido } & Omit<VistaProps, "datos">) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const factura = pedido.documento.tipo === "factura";

  async function emitir(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const datos = Object.fromEntries(new FormData(event.currentTarget));
    setOcupado(true);
    setError("");
    try {
      const actualizado = await api<Pedido>(`pedidos/${pedido.id}/dtemite`, "POST", datos);
      avisar(`Documento emitido · Folio ${actualizado.documento.numero}`);
      dialog.current?.close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo verificar la emisión.");
    } finally {
      try {
        await recargar();
      } finally {
        setOcupado(false);
      }
    }
  }

  return (
    <>
      <button type="button" className="btn" onClick={() => dialog.current?.showModal()}>Emitir con DTEmite</button>
      <dialog ref={dialog} className="panel pad" style={{ maxWidth: 520, width: "calc(100% - 32px)", margin: "auto" }}
        aria-labelledby={`emitir-${pedido.id}`} onCancel={(e) => { if (ocupado) e.preventDefault(); }}>
        <form className="stack" onSubmit={emitir}>
          <h2 id={`emitir-${pedido.id}`}>Emitir {pedido.documento.tipo}</h2>
          <p>{pedido.id} · {clp(pedido.total)} con IVA</p>
          {factura && (
            <>
              <label className="f">RUT de facturación<input name="rut" defaultValue={pedido.cliente.rut} required maxLength={20} /></label>
              <label className="f">Razón social<input name="razon" required maxLength={100} /></label>
              <label className="f">Giro<input name="giro" required maxLength={40} /></label>
              <label className="f">Dirección de facturación<input name="direccion" required maxLength={70} /></label>
              <div className="two">
                <label className="f">Comuna<input name="comuna" required maxLength={20} /></label>
                <label className="f">Ciudad<input name="ciudad" required maxLength={20} /></label>
              </div>
              {pedido.pago === "Pendiente" && (
                <label className="f">Vencimiento de la factura<input name="vence" type="date" min={hoyChile()} required /></label>
              )}
            </>
          )}
          <div role="alert" className="err">{error}</div>
          <div className="btnrow">
            <button type="button" className="btn" disabled={ocupado} onClick={() => dialog.current?.close()}>Volver</button>
            <button type="submit" className="btn primary" disabled={ocupado}>{ocupado ? "Enviando…" : "Confirmar emisión"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
