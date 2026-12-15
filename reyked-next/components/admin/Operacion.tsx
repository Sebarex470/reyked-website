"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  calcularCaja, estimarBencina, fechaChile, type BencinaJueves, type CajaEntrada,
  type CierreCaja, type Despacho, type RegistrosOperacion, type Sueldo,
} from "@/lib/operacion";
import { api, clp } from "./api";
import type { VistaProps } from "./AdminApp";

const SECCIONES = {
  caja: "Cierre de caja",
  despachos: "Despachos",
  bencina: "Bencina de jueves",
  sueldos: "Sueldos",
} as const;
type Seccion = keyof typeof SECCIONES;
const hoy = () => fechaChile();
const texto = (f: FormData, campo: string) => String(f.get(campo) ?? "");
const monto = (f: FormData, campo: string) => texto(f, campo) === "" ? null : Number(f.get(campo));
const idNuevo = () => crypto.randomUUID();

function CampoMonto({ nombre, etiqueta, valor, requerido = true, min = 0, step = 1 }: {
  nombre: string; etiqueta: string; valor?: number; requerido?: boolean; min?: number; step?: number;
}) {
  return <label className="f">{etiqueta}
    <input name={nombre} type="number" min={min} step={step} defaultValue={valor} required={requerido} />
  </label>;
}

function useRegistros<K extends Seccion>(seccion: K, avisar: VistaProps["avisar"]) {
  const [filas, setFilas] = useState<RegistrosOperacion[K][] | null>(null);
  const [errorCarga, setErrorCarga] = useState("");
  const [errorGuardar, setErrorGuardar] = useState("");
  const [guardando, setGuardando] = useState(false);
  const activo = useRef(false);
  const envio = useRef(false);
  const clave = "operacion/" + seccion;
  useEffect(() => {
    activo.current = true;
    let cancelado = false;
    api<RegistrosOperacion[K][]>(clave).then(f => {
      if (!cancelado) setFilas(f);
    }).catch(e => {
      if (!cancelado) setErrorCarga(e instanceof Error ? e.message : "Error al cargar.");
    });
    return () => { cancelado = true; activo.current = false; };
  }, [clave]);

  async function guardar(payload: unknown) {
    if (envio.current) return false;
    envio.current = true;
    setGuardando(true);
    setErrorGuardar("");
    try {
      const fila = await api<RegistrosOperacion[K]>(clave, "POST", payload);
      if (activo.current) {
        const claveFila = (r: RegistrosOperacion[K]) => "id" in r ? r.id : r.fecha;
        const periodo = (r: RegistrosOperacion[K]) => "fecha" in r ? r.fecha : r.mes;
        setFilas(f => [fila, ...(f ?? []).filter(r => claveFila(r) !== claveFila(fila))]
          .sort((a, b) => periodo(b).localeCompare(periodo(a))));
        avisar("Registro guardado");
      }
      return true;
    } catch (e) {
      if (activo.current) setErrorGuardar(e instanceof Error ? e.message : "Error al guardar.");
      return false;
    } finally {
      envio.current = false;
      if (activo.current) setGuardando(false);
    }
  }
  return { filas, errorCarga, errorGuardar, guardando, guardar };
}

function Historial({ pendiente, error, vacio, children }: {
  pendiente: boolean; error: string; vacio: boolean; children: React.ReactNode;
}) {
  if (error) return <p className="err" role="alert">{error}</p>;
  if (pendiente) return <p role="status">Cargando registros…</p>;
  if (vacio) return <div className="empty">Aún no hay registros.</div>;
  return <div className="adm-scroll">{children}</div>;
}

export function Operacion(props: VistaProps) {
  const [seccion, setSeccion] = useState<Seccion>("caja");
  return <section>
    <nav className="adm-filtros-operacion" aria-label="Operación">
      {Object.entries(SECCIONES).map(([id, label]) => (
        <button type="button" key={id} className={"btn" + (id === seccion ? " primary" : "")}
          aria-pressed={id === seccion} onClick={() => setSeccion(id as Seccion)}>{label}</button>
      ))}
    </nav>
    {seccion === "caja" && <Caja {...props} />}
    {seccion === "despachos" && <Despachos avisar={props.avisar} />}
    {seccion === "bencina" && <Bencina avisar={props.avisar} />}
    {seccion === "sueldos" && <Sueldos avisar={props.avisar} />}
  </section>;
}

const cajaInicial: CajaEntrada = {
  fecha: "", fondo: 0, ventasMostrador: 0, otrosIngresos: 0, salidas: 0, contado: 0, nota: "",
};
export function Caja({ datos, avisar }: VistaProps) {
  const registros = useRegistros("caja", avisar);
  const [entrada, setEntrada] = useState<CajaEntrada>(() => ({ ...cajaInicial, fecha: hoy() }));
  const [contado, setContado] = useState("");
  const previo = calcularCaja(entrada, datos.pedidos);
  const yaCerrado = registros.filas?.find(r => r.fecha === entrada.fecha);
  const resumen = yaCerrado ?? previo;
  const sePuedeCerrar = !registros.guardando && !!registros.filas && !yaCerrado && !!contado && previo.sinMedio === 0;
  const campos = [
    ["fondo", "Fondo inicial"], ["ventasMostrador", "Ventas en efectivo fuera del panel"],
    ["otrosIngresos", "Otros ingresos en efectivo"], ["salidas", "Salidas de efectivo"],
  ] as const;

  async function cerrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sePuedeCerrar) return;
    await registros.guardar(entrada);
  }

  return <>
    <h2>Cierre de caja diario</h2>
    <p className="fine">Los pedidos pagados del día se suman por medio de pago. Ingresa aparte el efectivo cobrado fuera del panel, las salidas y el dinero que contaste.</p>
    <form className="adm-grid-form" onSubmit={cerrar}>
      <label className="f">Fecha del cierre<input type="date" required max={hoy()} value={entrada.fecha}
        onChange={e => setEntrada({ ...entrada, fecha: e.target.value })} /></label>
      {campos.map(([campo, etiqueta]) => (
        <label className="f" key={campo}>{etiqueta}<input type="number" min={0} step={1} required value={entrada[campo]}
          onChange={e => setEntrada({ ...entrada, [campo]: Number(e.target.value) })} /></label>
      ))}
      <label className="f">Efectivo contado<input type="number" min={0} step={1} required value={contado}
        onChange={e => { setContado(e.target.value); setEntrada({ ...entrada, contado: Number(e.target.value) }); }} /></label>
      <label className="f">Observación<input maxLength={250} value={entrada.nota} onChange={e => setEntrada({ ...entrada, nota: e.target.value })} /></label>
      <button className="btn primary" disabled={!sePuedeCerrar}>Guardar cierre</button>
    </form>
    {previo.sinMedio > 0 && <p className="note">Hay {clp(previo.sinMedio)} en pedidos pagados sin medio de pago. Complétalo en Pedidos.</p>}
    {yaCerrado && <p className="note">El cierre de esta fecha está en el historial.</p>}
    {registros.errorGuardar && <p className="err" role="alert">{registros.errorGuardar}</p>}
    <div className="adm-kpis">
      <Indicador label="Efectivo de pedidos" valor={clp(resumen.efectivoPedidos)} />
      <Indicador label="Pagos por otros medios" valor={clp(resumen.otrosMedios)} />
      <Indicador label="Efectivo esperado" valor={clp(resumen.esperado)} />
      <Indicador label="Diferencia de caja" valor={contado || yaCerrado ? clp(resumen.diferencia) : "—"} />
    </div>
    <h3>Historial de cierres</h3>
    <Historial pendiente={!registros.filas} error={registros.errorCarga} vacio={!registros.filas?.length}>
      <table className="adm-tbl">
        <thead><tr><th>Fecha</th><th className="r">Efectivo esperado</th><th className="r">Contado</th><th className="r">Diferencia</th><th className="r">Otros medios</th><th>Observación</th></tr></thead>
        <tbody>{registros.filas?.map(r => <FilaCaja key={r.fecha} fila={r} />)}</tbody>
      </table>
    </Historial>
  </>;
}

function FilaCaja({ fila: r }: { fila: CierreCaja }) {
  return <tr><td>{r.fecha}</td><td className="r">{clp(r.esperado)}</td><td className="r">{clp(r.contado)}</td>
    <td className="r"><strong>{clp(r.diferencia)}</strong></td><td className="r">{clp(r.otrosMedios)}</td><td>{r.nota}</td></tr>;
}

function Indicador({ label, valor }: { label: string; valor: string }) {
  return <div className="adm-kpi"><small>{label}</small><strong>{valor}</strong></div>;
}

function Despachos({ avisar }: Pick<VistaProps, "avisar">) {
  const r = useRegistros("despachos", avisar);
  const id = useRef("");
  const [modalidad, setModalidad] = useState<Despacho["modalidad"]>("propio");
  const [previo, setPrevio] = useState<{ costo: number; cobro: number } | null>(null);
  const campos = (f: FormData) => ({
    km: monto(f, "km"), rendimiento: monto(f, "rendimiento"), litro: monto(f, "litro"), tarifaCourier: monto(f, "tarifaCourier"),
    adicionales: monto(f, "adicionales"), recargo: monto(f, "recargo"),
  });

  function actualizar(f: HTMLFormElement) {
    const camposFormulario = new FormData(f);
    const v = campos(camposFormulario);
    const modo = camposFormulario.get("modalidad");
    const base = modo === "courier" ? v.tarifaCourier
      : (v.km && v.rendimiento && v.litro ? estimarBencina(v.km, v.rendimiento, v.litro) : null);
    if (base === null || v.adicionales === null || v.recargo === null) return setPrevio(null);
    setPrevio({ costo: base + v.adicionales, cobro: base + v.adicionales + v.recargo });
  }

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    id.current ||= idNuevo();
    if (await r.guardar({ id: id.current, modalidad, fecha: texto(f, "fecha"), comuna: texto(f, "comuna"),
      referencia: texto(f, "referencia"), ...campos(f) })) {
      id.current = "";
      form.reset();
      setModalidad("propio");
      setPrevio(null);
    }
  }

  return <>
    <h2>Cotizar despacho</h2>
    <p className="fine">Registra el costo y el monto que cobrarás por cada despacho. En reparto propio usa los kilómetros totales del viaje.</p>
    <form className="adm-grid-form" onSubmit={guardar} onChange={e => actualizar(e.currentTarget)}>
      <label className="f">Fecha<input name="fecha" type="date" defaultValue={hoy()} required /></label>
      <label className="f">Comuna<input name="comuna" maxLength={80} required /></label>
      <label className="f">N.º de pedido o referencia<input name="referencia" maxLength={50} /></label>
      <label className="f">Modalidad<select name="modalidad" value={modalidad} onChange={e => setModalidad(e.target.value as Despacho["modalidad"])}>
        <option value="propio">Reparto propio</option><option value="courier">Courier</option>
      </select></label>
      {modalidad === "propio" ? <CamposBencina /> : <CampoMonto nombre="tarifaCourier" etiqueta="Tarifa del courier (CLP)" />}
      <CampoMonto nombre="adicionales" etiqueta="Peajes, embalaje y otros (CLP)" valor={0} />
      <CampoMonto nombre="recargo" etiqueta="Recargo al cliente (CLP)" valor={0} />
      {previo && <p className="fine">Costo {clp(previo.costo)} · Cobro {clp(previo.cobro)}</p>}
      <button className="btn primary" disabled={r.guardando || r.filas === null}>Guardar despacho</button>
    </form>
    {r.errorGuardar && <p className="err" role="alert">{r.errorGuardar}</p>}
    <h3>Despachos guardados</h3>
    <Historial pendiente={!r.filas} error={r.errorCarga} vacio={!r.filas?.length}>
      <table className="adm-tbl"><thead><tr><th>Fecha</th><th>Comuna</th><th>Referencia</th><th>Modalidad</th><th className="r">Costo</th><th className="r">Cobro</th></tr></thead>
        <tbody>{r.filas?.map(d => <tr key={d.id}><td>{d.fecha}</td><td>{d.comuna}</td><td>{d.referencia || "—"}</td>
          <td>{d.modalidad === "propio" ? "Propio" : "Courier"}</td><td className="r">{clp(d.costo)}</td><td className="r"><strong>{clp(d.cobro)}</strong></td></tr>)}</tbody>
      </table>
    </Historial>
  </>;
}

function CamposBencina() {
  return <>
    <CampoMonto nombre="km" etiqueta="Kilómetros totales" min={0.1} step={0.1} />
    <CampoMonto nombre="rendimiento" etiqueta="Rendimiento (km/L)" min={0.1} step={0.1} />
    <CampoMonto nombre="litro" etiqueta="Precio por litro (CLP)" min={1} />
  </>;
}

function Bencina({ avisar }: Pick<VistaProps, "avisar">) {
  const r = useRegistros("bencina", avisar);
  const id = useRef("");
  const [edicion, setEdicion] = useState<BencinaJueves | null>(null);
  const jueves = new Map<string, { estimado: number; real: number; pendientes: number; confirmados: number }>();
  for (const b of r.filas ?? []) {
    const total = jueves.get(b.fecha) ?? { estimado: 0, real: 0, pendientes: 0, confirmados: 0 };
    total.estimado += b.estimado;
    if (b.real === null) total.pendientes++;
    else {
      total.real += b.real;
      total.confirmados++;
    }
    jueves.set(b.fecha, total);
  }

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    id.current ||= idNuevo();
    if (await r.guardar({ id: edicion?.id ?? id.current, fecha: texto(f, "fecha"), recorrido: texto(f, "recorrido"),
      km: monto(f, "km"), rendimiento: monto(f, "rendimiento"), litro: monto(f, "litro"), real: monto(f, "real") })) {
      id.current = "";
      form.reset();
      setEdicion(null);
    }
  }

  return <>
    <h2>Bencina de cada jueves</h2>
    <p className="fine">El estimado se calcula con los kilómetros del recorrido, el rendimiento del vehículo y el precio por litro. Completa el gasto real cuando lo tengas.</p>
    <form className="adm-grid-form" key={edicion?.id ?? "nuevo"} onSubmit={guardar}>
      <label className="f">Fecha del jueves<input type="date" name="fecha" defaultValue={edicion?.fecha} required /></label>
      <label className="f">Recorrido<input name="recorrido" maxLength={120} defaultValue={edicion?.recorrido} required /></label>
      <CampoMonto nombre="km" etiqueta="Kilómetros totales" min={0.1} step={0.1} valor={edicion?.km} />
      <CampoMonto nombre="rendimiento" etiqueta="Rendimiento (km/L)" min={0.1} step={0.1} valor={edicion?.rendimiento} />
      <CampoMonto nombre="litro" etiqueta="Precio por litro (CLP)" min={1} valor={edicion?.litro} />
      <CampoMonto nombre="real" etiqueta="Gasto real (CLP, opcional)" requerido={false} valor={edicion?.real ?? undefined} />
      <button className="btn primary" disabled={r.guardando || r.filas === null}>{edicion ? "Actualizar recorrido" : "Guardar recorrido"}</button>
      {edicion && <button type="button" className="btn" onClick={() => setEdicion(null)}>Cancelar edición</button>}
    </form>
    {r.errorGuardar && <p className="err" role="alert">{r.errorGuardar}</p>}
    <h3>Totales por jueves</h3>
    <Historial pendiente={!r.filas} error={r.errorCarga} vacio={!r.filas?.length}>
      <table className="adm-tbl"><thead><tr><th>Jueves</th><th className="r">Estimado</th><th className="r">Real registrado</th><th>Gastos por confirmar</th></tr></thead>
        <tbody>{[...jueves].map(([fecha, total]) => <tr key={fecha}><td>{fecha}</td><td className="r">{clp(total.estimado)}</td>
          <td className="r">{total.confirmados ? clp(total.real) : "—"}</td><td>{total.pendientes || "—"}</td></tr>)}</tbody>
      </table>
      <h3>Recorridos</h3>
      <table className="adm-tbl"><thead><tr><th>Fecha</th><th>Recorrido</th><th className="r">Km</th><th className="r">Estimado</th><th className="r">Real</th><th>Acción</th></tr></thead>
        <tbody>{r.filas?.map(b => <tr key={b.id}><td>{b.fecha}</td><td>{b.recorrido}</td><td className="r">{b.km}</td>
          <td className="r">{clp(b.estimado)}</td><td className="r">{b.real === null ? "—" : clp(b.real)}</td>
          <td><button type="button" className="btn" onClick={() => setEdicion(b)}>Editar</button></td></tr>)}</tbody>
      </table>
    </Historial>
  </>;
}

function Sueldos({ avisar }: Pick<VistaProps, "avisar">) {
  const r = useRegistros("sueldos", avisar);
  const id = useRef("");
  const [mes, setMes] = useState(() => hoy().slice(0, 7));
  const [edicion, setEdicion] = useState<Sueldo | null>(null);
  const filas = r.filas?.filter(s => s.mes === mes) ?? [];
  const totales = filas.reduce((ac, s) => ({ liquido: ac.liquido + s.liquido, pagado: ac.pagado + s.pagado }), { liquido: 0, pagado: 0 });

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    id.current ||= idNuevo();
    if (await r.guardar({ id: edicion?.id ?? id.current, mes, persona: texto(f, "persona"),
      liquido: monto(f, "liquido"), pagado: monto(f, "pagado"), ultimoPago: texto(f, "ultimoPago") })) {
      id.current = "";
      form.reset();
      setEdicion(null);
    }
  }

  return <>
    <h2>Control de sueldos</h2>
    <p className="fine">Ingresa el líquido indicado en la liquidación y actualiza el total pagado cuando hagas un abono. Cada fila corresponde a una persona y mes.</p>
    <label className="f adm-mes-operacion">Mes de los sueldos<input type="month" value={mes}
      onChange={e => { setMes(e.target.value); setEdicion(null); }} required /></label>
    <form className="adm-grid-form" key={edicion?.id ?? mes} onSubmit={guardar}>
      <label className="f">Nombre de la persona<input name="persona" maxLength={100} defaultValue={edicion?.persona} readOnly={!!edicion} required /></label>
      <CampoMonto nombre="liquido" etiqueta="Líquido del mes (CLP)" min={1} valor={edicion?.liquido} />
      <CampoMonto nombre="pagado" etiqueta="Total pagado (CLP)" valor={edicion?.pagado ?? 0} />
      <label className="f">Fecha del último abono<input name="ultimoPago" type="date" max={hoy()} defaultValue={edicion?.ultimoPago} /></label>
      <button className="btn primary" disabled={r.guardando || r.filas === null || !mes}>{edicion ? "Actualizar sueldo" : "Guardar sueldo"}</button>
      {edicion && <button type="button" className="btn" onClick={() => setEdicion(null)}>Cancelar edición</button>}
    </form>
    {r.errorGuardar && <p className="err" role="alert">{r.errorGuardar}</p>}
    {filas.length > 0 && <div className="adm-kpis">
      <Indicador label="Líquido del mes" valor={clp(totales.liquido)} />
      <Indicador label="Pagado" valor={clp(totales.pagado)} />
      <Indicador label="Saldo pendiente" valor={clp(totales.liquido - totales.pagado)} />
    </div>}
    <Historial pendiente={!r.filas} error={r.errorCarga} vacio={!filas.length}>
      <table className="adm-tbl"><thead><tr><th>Persona</th><th className="r">Líquido</th><th className="r">Pagado</th><th className="r">Pendiente</th><th>Último abono</th><th>Acción</th></tr></thead>
        <tbody>{filas.map(s => <tr key={s.id}><td>{s.persona}</td><td className="r">{clp(s.liquido)}</td>
          <td className="r">{clp(s.pagado)}</td><td className="r">{clp(s.liquido - s.pagado)}</td><td>{s.ultimoPago || "—"}</td>
          <td><button type="button" className="btn" onClick={() => setEdicion(s)}>Editar</button></td></tr>)}</tbody>
      </table>
    </Historial>
  </>;
}
