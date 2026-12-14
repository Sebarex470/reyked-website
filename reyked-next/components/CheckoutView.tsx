"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { LEGAL_VERSION, PRIVACY_PATH, TERMS_PATH } from "@/lib/legal";
import { KEY_COMPROBANTE, type Comprobante } from "@/lib/pedido-local";
import { STORE_ADDRESS } from "@/lib/site";
import { Crumbs } from "./Crumbs";
import { CartLines, TotBlock } from "./CartView";

export function CheckoutView() {
  const { cart, totals, ready, clear, productoPorId } = useCart();
  const router = useRouter();
  const [envio, setEnvio] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const finished = useRef(false);

  // Carrito vacío → volver al carrito (como el prototipo), salvo justo después de confirmar.
  useEffect(() => {
    if (ready && !totals.n && !finished.current) router.replace("/carrito");
  }, [ready, totals.n, router]);

  if (!ready || !totals.n) return <div className="wrap page"><h1>Solicitar pedido</h1></div>;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    const name = v("name"), phone = v("phone"), mail = v("mail"), rut = v("rut"), addr = v("addr");
    const terminosAceptados = f.has("terminos");
    const privacidadAutorizada = f.has("privacidad");
    let bad = "";
    if (!name) bad = "Escribe tu nombre.";
    else if (!/^[+\d][\d\s()-]{6,}$/.test(phone)) bad = "Escribe un teléfono válido.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) bad = "Escribe un correo válido.";
    else if (envio && !addr) bad = "Escribe la dirección de despacho.";
    else if (!terminosAceptados) bad = "Acepta los términos y condiciones para preparar tu solicitud.";
    else if (!privacidadAutorizada) bad = "Autoriza el uso de tus datos para que Reyked pueda gestionar tu solicitud.";
    if (bad) return setErr(bad);
    setErr("");
    setBusy(true);
    try {
      const r = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: Object.keys(cart).map((id) => ({ id, q: cart[id], precioNeto: productoPorId[id].p })),
          cliente: { nombre: name, tel: phone, mail, rut },
          entrega: envio ? "envio" : "retiro",
          dir: envio ? addr : "",
          consentimiento: { version: LEGAL_VERSION, terminosAceptados, privacidadAutorizada },
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (r.status === 400) router.refresh();
        throw new Error(data.error || "No se pudo registrar el pedido.");
      }
      const c: Comprobante = {
        id: data.id, items: data.items, sub: data.sub, iva: data.iva, total: data.total,
        del: envio ? "Envío a todo Chile (por pagar)" : `Retiro en tienda (${STORE_ADDRESS})`,
        addr: envio ? addr : "", name, phone, mail, rut,
      };
      try { sessionStorage.setItem(KEY_COMPROBANTE, JSON.stringify(c)); } catch { /* sin almacenamiento */ }
      finished.current = true;
      clear();
      router.push("/pedido");
    } catch (ex) {
      setErr(ex instanceof Error && ex.message !== "Failed to fetch" ? ex.message : "Sin conexión. Inténtalo de nuevo o escríbenos por WhatsApp.");
      setBusy(false);
    }
  }

  return (
    <div className="wrap page">
      <Crumbs items={[["Inicio", "/"], ["Carrito", "/carrito"], ["Solicitar pedido", null]]} />
      <h1>Solicitar pedido</h1>
      <div className="two-col">
        <form className="panel pad stack" onSubmit={onSubmit} noValidate>
          <div className="two">
            <label className="f" htmlFor="oName">Nombre y apellido<input id="oName" name="name" autoComplete="name" required /></label>
            <label className="f" htmlFor="oPhone">Teléfono<input id="oPhone" name="phone" type="tel" autoComplete="tel" required /></label>
          </div>
          <label className="f" htmlFor="oMail">Correo electrónico<input id="oMail" name="mail" type="email" autoComplete="email" required /></label>
          <label className="f" htmlFor="oRut">RUT o razón social (para factura o boleta)<input id="oRut" name="rut" placeholder="Opcional" /></label>
          <div className="pay" role="radiogroup" aria-label="Entrega">
            <label htmlFor="dPick">
              <input type="radio" name="del" id="dPick" checked={!envio} onChange={() => setEnvio(false)} />
              <span><b>Retiro en tienda</b>{STORE_ADDRESS}</span>
            </label>
            <label htmlFor="dShip">
              <input type="radio" name="del" id="dShip" checked={envio} onChange={() => setEnvio(true)} />
              <span><b>Envío a todo Chile</b>Costo y plazo por confirmar</span>
            </label>
          </div>
          {envio && (
            <label className="f" htmlFor="oAddr">Dirección de despacho
              <input id="oAddr" name="addr" autoComplete="street-address" placeholder="Calle, número, comuna, región" />
            </label>
          )}
          <p className="fine">Reyked te informará por WhatsApp el precio final, el medio de pago y, si eliges despacho, su costo y plazo antes de que aceptes la compra.</p>
          <div className="checkout-legal">
            <div>
              <input id="oTerminos" type="checkbox" name="terminos" required />
              <div>
                <label htmlFor="oTerminos">Acepto los términos y condiciones.</label>{" "}
                <Link href={TERMS_PATH} target="_blank" rel="noopener">Leer términos</Link>
              </div>
            </div>
            <div>
              <input id="oPrivacidad" type="checkbox" name="privacidad" required />
              <div>
                <label htmlFor="oPrivacidad">Autorizo el uso de mis datos para gestionar esta solicitud y su posventa.</label>{" "}
                <Link href={PRIVACY_PATH} target="_blank" rel="noopener">Leer política de privacidad</Link>
              </div>
            </div>
          </div>
          <div className="err" aria-live="polite">{err}</div>
          <button className="btn primary" type="submit" disabled={busy}>{busy ? "Preparando…" : "Preparar solicitud"}</button>
        </form>
        <aside className="sum">
          <h2>Tu pedido</h2>
          <div><CartLines editable={false} /></div>
          <TotBlock />
          <Link className="btn" href="/carrito">Editar carrito</Link>
        </aside>
      </div>
    </div>
  );
}
