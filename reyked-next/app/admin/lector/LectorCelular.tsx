"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { normalizarCodigo } from "@/lib/codigo-producto";

type Estado = "conectando" | "listo" | "vencido" | "error";

async function enviar(token: string, lectura?: { codigo: string; id: string }) {
  const respuesta = await fetch("/api/lector", {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json", "X-Requested-With": "reyked" },
    body: JSON.stringify({ token, ...lectura }),
  });
  if (respuesta.status === 410) return false;
  if (!respuesta.ok) {
    const datos = await respuesta.json().catch(() => null);
    throw new Error(datos?.error ?? "No se pudo enviar el código.");
  }
  return true;
}

export function LectorCelular() {
  const [estado, setEstado] = useState<Estado>("conectando");
  const [error, setError] = useState("");
  const [codigo, setCodigo] = useState("");
  const [enviado, setEnviado] = useState("");
  const [camara, setCamara] = useState<"apagada" | "abriendo" | "activa">("apagada");
  const [enviando, setEnviando] = useState(false);
  const token = useRef("");
  const video = useRef<HTMLVideoElement>(null);
  const cancelarCamara = useRef<(() => void) | null>(null);

  async function comprobar(vigente = () => true) {
    setEstado("conectando");
    setError("");
    try {
      const activo = token.current && await enviar(token.current);
      if (vigente()) setEstado(activo ? "listo" : "vencido");
    } catch {
      if (!vigente()) return;
      setEstado("error");
      setError("No se pudo conectar con el inventario. Revisa tu conexión a internet.");
    }
  }

  useEffect(() => {
    let vigente = true;
    token.current ||= window.location.hash.slice(1);
    // Evita que el token quede en la barra de direcciones mientras se usa la cámara.
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
    void comprobar(() => vigente);
    const detener = () => cancelarCamara.current?.();
    window.addEventListener("pagehide", detener);
    return () => {
      vigente = false;
      detener();
      window.removeEventListener("pagehide", detener);
    };
  }, []);

  async function transmitir(dato: string) {
    const normalizado = normalizarCodigo(dato);
    if (!normalizado) {
      setError("Ingresa un SKU o código de barras válido.");
      return;
    }
    setEnviando(true);
    setError("");
    setCodigo(normalizado);
    setEnviado("");
    try {
      if (await enviar(token.current, { codigo: normalizado, id: crypto.randomUUID() })) {
        setEnviado(normalizado);
        setCodigo("");
      } else {
        setEstado("vencido");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el código.");
    } finally {
      setEnviando(false);
    }
  }

  async function abrirCamara() {
    const elemento = video.current;
    if (!elemento || cancelarCamara.current) return;
    setError("");
    setEnviado("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Para usar la cámara, abre el lector por HTTPS en el navegador del celular.");
      return;
    }

    let vigente = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    function detener() {
      vigente = false;
      clearTimeout(timer);
      stream?.getTracks().forEach(pista => pista.stop());
      if (elemento) elemento.srcObject = null;
      cancelarCamara.current = null;
      setCamara("apagada");
    }
    cancelarCamara.current = detener;
    setCamara("abriendo");

    try {
      const { BarcodeFormat, BrowserMultiFormatReader, DecodeHintType } = await import("@zxing/library");
      if (!vigente) return;
      const lector = new BrowserMultiFormatReader(new Map([
        [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39,
          BarcodeFormat.ITF, BarcodeFormat.QR_CODE]],
      ]));
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
        facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 },
      } });
      if (!vigente) {
        stream.getTracks().forEach(pista => pista.stop());
        return;
      }
      elemento.srcObject = stream;
      await elemento.play();
      if (!vigente) return;
      setCamara("activa");

      function escanear() {
        if (!vigente || !elemento) return;
        let valor: string | undefined;
        if (elemento.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          try { valor = lector.decode(elemento).getText(); } catch { /* Continúa hasta detectar un código. */ }
        }
        if (valor) {
          detener();
          setCodigo(valor);
          void transmitir(valor);
          return;
        }
        timer = setTimeout(escanear, 240);
      }
      escanear();
    } catch {
      if (!vigente) return;
      detener();
      setError("No se pudo abrir la cámara. Revisa el permiso o escribe el código abajo.");
    }
  }

  function manual(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    cancelarCamara.current?.();
    void transmitir(codigo);
  }

  return <main className="adm-wrap lector-celular">
    <section className="panel pad">
      <div className="logo">REY<b>KED</b></div>
      <h1>Lector de SKU</h1>
      {estado === "conectando" && <p role="status">Conectando con Inventario…</p>}
      {estado === "vencido" && <p role="status">El vínculo terminó. Escanea un QR nuevo desde Inventario.</p>}
      {estado === "error" && <button type="button" className="btn" onClick={() => void comprobar()}>Reintentar conexión</button>}
      {estado === "listo" && <>
        <video ref={video} muted playsInline className="lector-video" hidden={camara === "apagada"} />
        {camara === "apagada" ? <button type="button" className="btn primary" disabled={enviando}
          onClick={() => void abrirCamara()}>{enviado ? "Escanear otro producto" : "Abrir cámara"}</button>
          : <button type="button" className="btn" onClick={() => cancelarCamara.current?.()}>Cerrar cámara</button>}
        {camara !== "apagada" && <p role="status">{camara === "abriendo" ? "Abriendo cámara…" : "Enfoca el código del producto."}</p>}
        {enviando && <p role="status">Enviando código…</p>}
        {enviado && <p role="status">Código enviado a Inventario <strong>{enviado}</strong></p>}
        <form className="adm-grid-form" onSubmit={manual}>
          <label className="f">Escribir código
            <input value={codigo} onChange={e => setCodigo(e.target.value)} maxLength={64} required
              autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          </label>
          <button type="submit" className="btn" disabled={enviando}>Enviar código</button>
        </form>
      </>}
      {error && <p className="err" role="alert">{error}</p>}
    </section>
  </main>;
}
