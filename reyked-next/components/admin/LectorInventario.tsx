"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { P, productoPorId } from "@/data/productos";
import { normalizarCodigo, type Lectura, type VinculoLector } from "@/lib/codigo-producto";
import { api } from "./api";

const rutaVinculo = "inventario/lector";
const rutaCodigo = "inventario/codigo";
type Resultado = { codigo: string; producto: string | null; asociado: boolean };

function QrVinculo({ enlace }: { enlace: string }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const nodo = contenedor.current;
    let vigente = true;
    import("@zxing/library").then(({ BrowserQRCodeSvgWriter }) => {
      if (vigente) nodo?.replaceChildren(new BrowserQRCodeSvgWriter().write(enlace, 224, 224));
    }).catch(() => { if (vigente) setError(true); });
    return () => { vigente = false; };
  }, [enlace]);

  return error ? <p className="fine">Abre el enlace en el celular para vincularlo.</p>
    : <div className="lector-qr" ref={contenedor} role="img" aria-label="QR para vincular el celular" />;
}

export function LectorInventario({ principal, alIdentificar, alUsar }: {
  principal: boolean;
  alIdentificar: (producto: string) => void;
  alUsar: (producto: string) => void;
}) {
  const [vinculo, setVinculo] = useState<VinculoLector | null>(null);
  const [conectando, setConectando] = useState(false);
  const [estado, setEstado] = useState("");
  const [valor, setValor] = useState("");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const solicitud = useRef(0);

  async function resolver(codigoCrudo: string, aceptar: (producto: string) => void) {
    const codigo = normalizarCodigo(codigoCrudo);
    const numero = ++solicitud.current;
    setValor(codigoCrudo);
    setResultado(null);
    setError("");
    if (!codigo) {
      setError("Ingresa un SKU o código de barras válido.");
      return;
    }
    try {
      const respuesta = await api<Omit<Resultado, "codigo">>(rutaCodigo + "?codigo=" + encodeURIComponent(codigo));
      if (numero !== solicitud.current) return;
      setResultado({ codigo, ...respuesta });
      if (respuesta.producto && Object.hasOwn(productoPorId, respuesta.producto)) aceptar(respuesta.producto);
    } catch (err) {
      if (numero === solicitud.current) setError(err instanceof Error ? err.message : "No se pudo buscar el código.");
    }
  }

  const recibir = useEffectEvent((lectura: Lectura) => {
    void resolver(lectura.codigo, alIdentificar);
  });

  useEffect(() => {
    if (!vinculo) return;
    let vigente = true;
    let ultima = "";
    let timer: ReturnType<typeof setTimeout>;

    async function consultar() {
      if (!vinculo || !vigente) return;
      if (Date.now() >= vinculo.expira) {
        setVinculo(null);
        setEstado("El vínculo venció. Puedes conectar el celular otra vez.");
        return;
      }
      try {
        const datos = await api<{ activo: boolean; lectura: Lectura | null }>(rutaVinculo + "?id=" + vinculo.id);
        if (!vigente) return;
        if (!datos.activo) {
          setVinculo(null);
          setEstado("El vínculo terminó. Puedes conectar el celular otra vez.");
          return;
        }
        setEstado("");
        if (datos.lectura && datos.lectura.id !== ultima) {
          ultima = datos.lectura.id;
          recibir(datos.lectura);
        }
      } catch {
        if (vigente) setEstado("Se interrumpió la conexión. Reconectando…");
      }
      if (vigente) timer = setTimeout(consultar, 1600);
    }
    timer = setTimeout(consultar, 900);
    return () => { vigente = false; clearTimeout(timer); };
  }, [vinculo]);

  async function conectar() {
    setConectando(true);
    setEstado("");
    try {
      setVinculo(await api<VinculoLector>(rutaVinculo, "POST"));
    } catch (err) {
      setEstado(err instanceof Error ? err.message : "No se pudo crear el vínculo.");
    } finally {
      setConectando(false);
    }
  }

  async function desconectar() {
    if (!vinculo) return;
    setConectando(true);
    try {
      await api(rutaVinculo, "DELETE", { id: vinculo.id });
      setVinculo(null);
      setEstado("Celular desvinculado.");
    } catch {
      setEstado("No se pudo desvincular el celular. Vuelve a intentarlo.");
    } finally {
      setConectando(false);
    }
  }

  async function asociar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const producto = new FormData(e.currentTarget).get("producto");
    if (!resultado || typeof producto !== "string") return;
    const { codigo } = resultado;
    const numero = solicitud.current;
    setGuardando(true);
    setError("");
    try {
      await api(rutaCodigo, "PUT", { codigo, producto });
      if (numero === solicitud.current) await resolver(codigo, alIdentificar);
    } catch (err) {
      if (numero === solicitud.current) setError(err instanceof Error ? err.message : "No se pudo asociar el código.");
    } finally {
      setGuardando(false);
    }
  }

  async function quitar() {
    if (!resultado?.asociado) return;
    const { codigo } = resultado;
    const numero = solicitud.current;
    setGuardando(true);
    setError("");
    try {
      await api(rutaCodigo, "DELETE", { codigo });
      if (numero === solicitud.current) await resolver(codigo, alIdentificar);
    } catch (err) {
      if (numero === solicitud.current) setError(err instanceof Error ? err.message : "No se pudo quitar la asociación.");
    } finally {
      setGuardando(false);
    }
  }

  const producto = resultado?.producto && Object.hasOwn(productoPorId, resultado.producto)
    ? productoPorId[resultado.producto] : null;
  const enlace = vinculo ? new URL("/admin/lector#" + vinculo.token, window.location.origin).href : "";
  return <section className="panel pad lector-inventario">
    <h3>Lector de SKU</h3>
    {vinculo ? <div className="lector-vinculo">
      <QrVinculo enlace={enlace} />
      <div>
        <p>Escanea el QR con la cámara del celular y abre el enlace. El vínculo dura 15 minutos.</p>
        <div className="btnrow">
          <a className="btn" href={enlace} target="_blank" rel="noreferrer">Abrir lector</a>
          <button className="btn" type="button" disabled={conectando} onClick={() => void desconectar()}>Desconectar</button>
        </div>
      </div>
    </div> : <button className="btn primary" type="button" disabled={conectando} onClick={() => void conectar()}>
      {conectando ? "Generando QR…" : "Conectar celular"}
    </button>}
    {estado && <p className="fine" role="status">{estado}</p>}

    <form className="adm-grid-form" onSubmit={e => { e.preventDefault(); void resolver(valor, alIdentificar); }}>
      <label className="f">SKU o código de barras
        <input value={valor} maxLength={64} required onChange={e => {
          solicitud.current++;
          setValor(e.target.value);
          setResultado(null);
          setError("");
        }} />
      </label>
      <button type="submit" className="btn">Buscar código</button>
    </form>
    {error && <p className="err" role="alert">{error}</p>}
    {producto && <div className="lector-resultado">
      <p role="status"><strong>{producto.n}</strong> · {producto.code}</p>
      <div className="btnrow">
        <button type="button" className="btn" onClick={() => alUsar(producto.id)}>Usar en movimiento</button>
        {principal && resultado?.asociado && <button type="button" className="btn" disabled={guardando}
          onClick={() => void quitar()}>Quitar asociación</button>}
      </div>
    </div>}
    {resultado && !producto && <>
      <p role="status">El código {resultado.codigo} aún no está asociado a un producto.</p>
      {principal && <form key={resultado.codigo} className="adm-grid-form" onSubmit={asociar}>
        <label className="f">Producto para asociar
          <select name="producto" defaultValue="" required>
            <option value="">Selecciona</option>
            {P.map(p => <option key={p.id} value={p.id}>{p.code} · {p.n}</option>)}
          </select>
        </label>
        <button type="submit" className="btn" disabled={guardando}>Asociar código</button>
      </form>}
    </>}
  </section>;
}
