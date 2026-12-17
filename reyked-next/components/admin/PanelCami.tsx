"use client";

import { Reposicion } from "./Reposicion";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { P, aplicarPrecio, productoPorId } from "@/data/productos";
import { calcularIva } from "@/lib/iva";
import { estadoVencimiento, saldoCuenta, saldoDocumento, type GestionCami, type SeccionGestion } from "@/lib/gestion-cami";
import { api, clp, hoyChile } from "./api";
import type { VistaProps } from "./AdminApp";
import { Productos } from "./Productos";
import { Caja } from "./Operacion";
import { Pedidos } from "./Pedidos";
import { Facturas } from "./Facturas";
import { LectorInventario } from "./LectorInventario";

const modulos = [
  ["costos", "Costos y precios", "Registrar costos y publicar precios de venta."],
  ["margen", "IVA, margen y ganancia", "Revisar rentabilidad y simular el 35% por producto."],
  ["comisiones", "Comisiones", "Registrar costos de venta y tarjeta por pedido."],
  ["caja", "Cierre de caja", "Contar efectivo y explicar diferencias del día."],
  ["inventario", "Inventario", "Registrar movimientos y hacer recuentos."],
  ["facturas", "Facturas a 15 y 30 días", "Controlar cobros, pagos, abonos y vencimientos."],
  ["servicios", "Servicios", "Programar luz, internet y otros pagos."],
  ["saldos", "División de saldos", "Registrar cuentas y repartos internos."],
] as const;
type Modulo = (typeof modulos)[number][0];
const planes = [
  ["Rentabilidad", "Costos, IVA, margen y comisiones."],
  ["Operación diaria", "Cierre de caja e inventario."],
  ["Vencimientos", "Facturas a plazo y servicios."],
  ["Tesorería", "Repartir después de conciliar cuentas y reservas."],
];

function Campo({ nombre, etiqueta, tipo = "text", valor, requerido = true }: {
  nombre: string; etiqueta: string; tipo?: string; valor?: string | number; requerido?: boolean;
}) {
  return <label className="f">{etiqueta}<input name={nombre} type={tipo} defaultValue={valor} required={requerido}
    min={tipo === "number" ? 0 : undefined} step={tipo === "number" ? 1 : undefined} maxLength={130} /></label>;
}

function Elegir({ nombre, etiqueta, opciones, opcional = false }: {
  nombre: string; etiqueta: string; opciones: [string, string][]; opcional?: boolean;
}) {
  return <label className="f">{etiqueta}<select name={nombre} defaultValue="" required={!opcional}>
    <option value="">{opcional ? "Sin seleccionar" : "Selecciona"}</option>
    {opciones.map(([id, valor]) => <option key={id} value={id}>{valor}</option>)}
  </select></label>;
}

function Formulario({ seccion, titulo, children, guardar, extra, detalles }: {
  seccion: SeccionGestion; titulo: string; children: ReactNode; detalles?: React.Ref<HTMLDetailsElement>;
  guardar: (datos: object) => Promise<void>; extra?: object;
}) {
  const id = useRef("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado) return;
    const form = e.currentTarget;
    id.current ||= crypto.randomUUID();
    setOcupado(true);
    setError("");
    try {
      await guardar({ ...Object.fromEntries(new FormData(form)), ...extra, seccion, id: id.current });
      id.current = "";
      form.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setOcupado(false);
    }
  }
  return <details className="cami-form" ref={detalles}>
    <summary>{titulo}</summary>
    <form className="adm-grid-form" onSubmit={enviar}>
      <Campo nombre="fecha" etiqueta={seccion === "documentos" && !extra ? "Fecha de recepción de la factura" : "Fecha"} tipo="date" valor={hoyChile()} />
      {children}
      <button className="btn primary" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
      {error && <p className="err" role="alert">{error}</p>}
    </form>
  </details>;
}

function Tabla({ encabezados, filas }: { encabezados: string[]; filas: { id: string; celdas: ReactNode[] }[] }) {
  if (!filas.length) return <p className="empty">Aún no hay registros para mostrar.</p>;
  return <div className="adm-scroll"><table className="adm-tbl">
    <thead><tr>{encabezados.map(e => <th key={e} scope="col">{e}</th>)}</tr></thead>
    <tbody>{filas.map(f => <tr key={f.id}>{f.celdas.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
  </table></div>;
}

function Margen({ datos, gestion }: { datos: VistaProps["datos"]; gestion: GestionCami | null }) {
  const [busqueda, setBusqueda] = useState("");
  const [base, setBase] = useState("");
  const [objetivo, setObjetivo] = useState("35");
  const [venta, setVenta] = useState("");
  const [tarjeta, setTarjeta] = useState("");
  const pct = Number(objetivo) / 100;
  const resumen = useMemo(() => {
    const filas = new Map<string, { unidades: number; ganancia: number; incompleto: boolean }>();
    for (const pedido of datos.pedidos) {
      if (pedido.pago !== "Pagado" || pedido.estado === "Cancelado") continue;
      const comision = gestion?.comisiones.find(c => c.pedido === pedido.id);
      let netoAcumulado = 0;
      let asignado = 0;
      for (const i of pedido.items) {
        const ficha = filas.get(i.id) ?? { unidades: 0, ganancia: 0, incompleto: false };
        const neto = i.p * i.q;
        netoAcumulado += neto;
        const comisiones = comision && pedido.sub > 0 ? Math.round((comision.venta + comision.tarjeta) * netoAcumulado / pedido.sub) : 0;
        ficha.unidades += i.q;
        ficha.incompleto ||= !comision || i.costo <= 0 || pedido.sub <= 0;
        ficha.ganancia += neto - i.costo * i.q - (comisiones - asignado);
        asignado = comisiones;
        filas.set(i.id, ficha);
      }
    }
    return filas;
  }, [datos.pedidos, gestion]);
  const productos = P.filter(p => (p.n + " " + p.code).toLowerCase().includes(busqueda.toLowerCase())).slice(0, 70);
  return <>
    <p className="fine">La ganancia real usa el costo guardado al vender y las comisiones registradas. Las simulaciones usan los importes por unidad que ingreses.</p>
    <div className="adm-grid-form">
      <label className="f">Buscar producto<input type="search" value={busqueda} onChange={e => setBusqueda(e.target.value)} /></label>
      <label className="f">Objetivo por producto (%)<input type="number" min={0} max={99} value={objetivo} onChange={e => setObjetivo(e.target.value)} /></label>
      <label className="f">Base del objetivo<select value={base} onChange={e => setBase(e.target.value)}>
        <option value="">Selecciona la base</option><option value="margen">Margen sobre venta neta</option><option value="recargo">Recargo sobre costo</option>
      </select></label>
      <label className="f">Comisión venta por unidad<input type="number" min={0} value={venta} onChange={e => setVenta(e.target.value)} /></label>
      <label className="f">Comisión tarjeta por unidad<input type="number" min={0} value={tarjeta} onChange={e => setTarjeta(e.target.value)} /></label>
    </div>
    <Tabla encabezados={["Producto", "Costo neto", "Precio neto", "IVA 19%", "Precio final", "Margen bruto", "Neto objetivo", "Ganancia estimada c/u", "Ganancia real acumulada"]}
      filas={productos.map(p => {
        const costo = datos.costos[p.id] || 0;
        const neto = aplicarPrecio(p, datos.precios).p;
        const iva = calcularIva(neto);
        const ficha = resumen.get(p.id);
        const sugerido = costo && base && objetivo !== "" && pct >= 0 && pct < 1
          ? Math.ceil(Math.round(costo * (base === "margen" ? 1 / (1 - pct) : 1 + pct) * 1e8) / 1e8) : null;
        return {id:p.id,celdas:[p.n + " · " + p.code, costo ? clp(costo) : "Sin costo", neto ? clp(neto) : "Cotizar", neto ? clp(iva) : "—", neto ? clp(neto + iva) : "—",
          costo && neto ? `${((neto-costo)*100/neto).toFixed(1)}%` : "—", sugerido === null ? "—" : clp(sugerido),
          venta !== "" && tarjeta !== "" && Number(venta) >= 0 && Number(tarjeta) >= 0 && costo && neto ? clp(neto-costo-Number(venta)-Number(tarjeta)) : "—",
          ficha ? ficha.incompleto ? "Faltan costos o comisiones" : clp(ficha.ganancia) : "Sin ventas cobradas"]};
      })} />
  </>;
}

type GestionProps = { gestion: GestionCami; guardar: (datos: object) => Promise<void> };

type EstadoInventario = {
  stock: Record<string, number>;
  hoja: { url: string; ultimaSync?: string; error?: string } | null;
};

export function Inventario({ gestion, guardar, principal = false }: GestionProps & { principal?: boolean }) {
  const [datos, setDatos] = useState<EstadoInventario | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const cargar = () => api<EstadoInventario>("inventario").then(setDatos);
  useEffect(() => {
    let activo = true;
    api<EstadoInventario>("inventario").then(d => { if (activo) setDatos(d); })
      .catch(e => { if (activo) setMensaje(e.message); });
    return () => { activo = false; };
  }, [gestion.stock]);

  async function actualizar(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    setOcupado(true);
    setMensaje("");
    try {
      if (e) await api("inventario", "PUT", { url: new FormData(e.currentTarget).get("hojaUrl") });
      await cargar();
      setMensaje(e ? "Planilla vinculada." : "Inventario actualizado.");
    } catch (err) {
      setMensaje(err instanceof Error ? err.message : "No se pudo actualizar.");
    } finally {
      setOcupado(false);
    }
  }
  const [buscar, setBuscar] = useState("");
  const [minimo, setMinimo] = useState(5);
  const productos = P.filter(p => (p.n + " " + p.code).toLowerCase().includes(buscar.toLowerCase()));
  const nombre = (id: string) => productoPorId[id]?.n ?? id;
  const movimiento = useRef<HTMLDetailsElement>(null);
  function usarProducto(id: string, reemplazar: boolean) {
    const detalles = movimiento.current;
    const selector = detalles?.querySelector<HTMLSelectElement>('select[name="sku"]');
    const cantidad = detalles?.querySelector<HTMLInputElement>('input[name="cantidad"]');
    if (!selector || !detalles) return;
    if (selector.value && selector.value !== id) {
      if (!reemplazar) return;
      if (cantidad) cantidad.value = "";
    }
    selector.value = id;
    detalles.open = true;
    if (reemplazar) selector.focus();
  }
  return <>
    <p className="fine">Los conteos y movimientos de esta pantalla actualizan la tienda. Un conteo reemplaza el stock de ese producto.</p>
    <div className="panel pad">
      <h3>Google Sheets</h3>
      {datos?.hoja && <p><a href={datos.hoja.url} target="_blank" rel="noreferrer">Abrir planilla de inventario</a></p>}
      {datos?.hoja?.ultimaSync && <p className="fine">Última lectura: {new Date(datos.hoja.ultimaSync).toLocaleString("es-CL", { timeZone: "America/Santiago" })}</p>}
      {datos?.hoja?.error && <p className="err" role="alert">{datos.hoja.error}</p>}
      {principal && <form className="adm-grid-form" onSubmit={actualizar}>
        <label className="f">Enlace de la pestaña Inventario<input name="hojaUrl" type="url" defaultValue={datos?.hoja?.url} key={datos?.hoja?.url} required /></label>
        <button className="btn" disabled={ocupado}>Vincular planilla</button>
      </form>}
      {datos?.hoja && <button className="btn" type="button" disabled={ocupado} onClick={() => void actualizar()}>Actualizar vista</button>}
      {mensaje && <p role="status">{mensaje}</p>}
    </div>
    <LectorInventario principal={principal}
      alIdentificar={id => {
        setBuscar(productoPorId[id].code);
        usarProducto(id, false);
      }}
      alUsar={id => usarProducto(id, true)} />
    <Formulario seccion="stock" titulo="Registrar movimiento o conteo" guardar={guardar} detalles={movimiento}>
      <Elegir nombre="sku" etiqueta="Producto" opciones={P.map(p => [p.id, p.code + " · " + p.n])} />
      <Elegir nombre="tipo" etiqueta="Movimiento" opciones={[["entrada","Entrada"],["salida","Salida"],["devolucion","Devolución"],["conteo","Conteo físico"]]} />
      <Campo nombre="cantidad" etiqueta="Unidades (total contado si es recuento)" tipo="number" />
      <Campo nombre="referencia" etiqueta="Motivo o referencia de pedido" />
    </Formulario>
    <div className="adm-grid-form">
      <label className="f">Buscar producto<input type="search" value={buscar} onChange={e => setBuscar(e.target.value)} /></label>
      <label className="f">Umbral de vista previa (solo esta tabla)<input type="number" min={0} value={minimo} onChange={e => setMinimo(Number(e.target.value))} /></label>
    </div>
    <Tabla encabezados={["SKU", "Producto", "Stock operativo", "Alerta"]} filas={productos.map(p => {
      const n = datos?.stock[p.id];
      return {id:p.id,celdas:[p.code,p.n,n ?? "—",n !== undefined && n <= minimo ? "Stock bajo" : "—"]};
    })} />
    <h3>Historial de movimientos</h3>
    <Tabla encabezados={["Fecha","Producto","Movimiento","Unidades","Referencia"]} filas={[...gestion.stock].reverse().map(m => ({id:m.id,celdas:[m.fecha,nombre(m.sku),m.tipo,m.cantidad,m.referencia]}))} />
  </>;
}

function Comisiones({ gestion, guardar, datos }: GestionProps & Pick<VistaProps, "datos">) {
  const cobrados = datos.pedidos.filter(p => p.pago === "Pagado" && p.estado !== "Cancelado");
  const asignados = new Set(gestion.comisiones.map(c => c.pedido));
  return <>
    <p className="fine">Registra las comisiones cobradas. Ingresa cero si una comisión no aplica.</p>
    <Formulario seccion="comisiones" titulo="Registrar liquidación de un pedido" guardar={guardar}>
      <Elegir nombre="pedido" etiqueta="Pedido pagado" opciones={cobrados.filter(p => !asignados.has(p.id)).map(p => [p.id, p.id + " · " + clp(p.total)])} />
      <Campo nombre="canal" etiqueta="Canal" requerido={false} /><Campo nombre="vendedor" etiqueta="Vendedor" requerido={false} />
      <Campo nombre="proveedor" etiqueta="Proveedor de tarjeta" requerido={false} />
      <Campo nombre="estimadaVenta" etiqueta="Comisión comercial estimada" tipo="number" requerido={false} />
      <Campo nombre="estimadaTarjeta" etiqueta="Comisión tarjeta estimada" tipo="number" requerido={false} />
      <Campo nombre="venta" etiqueta="Comisión comercial real" tipo="number" />
      <Campo nombre="tarjeta" etiqueta="Comisión tarjeta real" tipo="number" />
      <Campo nombre="referencia" etiqueta="Referencia de liquidación o abono" />
    </Formulario>
    <Tabla encabezados={["Pedido","Medio de pago","Estimadas","Comisión venta","Comisión tarjeta","Referencia"]} filas={[...gestion.comisiones].reverse().map(c => ({id:c.id,celdas:[
      c.pedido,cobrados.find(p => p.id === c.pedido)?.medioPago || "—",
      c.estimadaVenta === null || c.estimadaTarjeta === null ? "—" : clp(c.estimadaVenta + c.estimadaTarjeta),
      clp(c.venta),clp(c.tarjeta),c.referencia]}))} />
  </>;
}

function Vencimientos({ gestion, guardar, datos, servicios = false }: GestionProps & Pick<VistaProps, "datos"> & { servicios?: boolean }) {
  const documentos = gestion.documentos.filter(d => (d.clase === "servicio") === servicios);
  const pendientes = documentos.filter(d => saldoDocumento(d, gestion.abonos) > 0);
  const pagos = gestion.abonos.filter(a => documentos.some(d => d.id === a.documento));
  return <>
    {!servicios && <p className="fine">Registra los abonos aquí y confirma el cobro del pedido desde Cierre de caja cuando se complete. Los vencimientos se calculan desde la recepción de la factura.</p>}
    <Formulario seccion="documentos" titulo={servicios ? "Registrar servicio del mes" : "Registrar factura a plazo"} guardar={guardar}
      extra={servicios ? {clase:"servicio"} : undefined}>
      {servicios ? <>
        <Campo nombre="nombre" etiqueta="Servicio y proveedor (luz, internet u otro)" />
        <Campo nombre="periodo" etiqueta="Período" tipo="month" />
        <Campo nombre="vence" etiqueta="Vencimiento" tipo="date" />
      </> : <>
        <Elegir nombre="clase" etiqueta="Tipo de factura" opciones={[["cobrar","Por cobrar"],["pagar","Por pagar"]]} />
        <Campo nombre="nombre" etiqueta="Cliente o proveedor" />
        <Campo nombre="folio" etiqueta="Folio" />
        <Elegir nombre="plazo" etiqueta="Plazo desde la recepción" opciones={[["15","15 días"],["30","30 días"]]} />
        <Elegir nombre="pedido" etiqueta="Pedido pendiente (solo por cobrar)" opcional
          opciones={datos.pedidos.filter(p => p.pago === "Pendiente" && p.estado !== "Cancelado").map(p => [p.id,p.id + " · " + clp(p.total)])} />
      </>}
      <Campo nombre="monto" etiqueta="Monto total" tipo="number" />
    </Formulario>
    {pendientes.length > 0 && <Formulario seccion="abonos" titulo="Registrar abono o pago" guardar={guardar}>
      <Elegir nombre="documento" etiqueta="Documento o servicio" opciones={pendientes.map(d => [d.id,`${d.nombre} · ${d.folio || d.periodo} · ${clp(saldoDocumento(d, gestion.abonos))}`])} />
      <Campo nombre="monto" etiqueta="Monto del pago" tipo="number" />
      <Campo nombre="referencia" etiqueta="Cuenta y referencia del comprobante" />
    </Formulario>}
    <Tabla encabezados={["Nombre","Detalle","Vence","Saldo","Alerta"]} filas={[...documentos].sort((a,b)=>a.vence.localeCompare(b.vence)).map(d => {
      const saldo = saldoDocumento(d, gestion.abonos);
      return {id:d.id,celdas:[d.nombre, servicios ? d.periodo : `${d.clase === "cobrar" ? "Por cobrar" : "Por pagar"} · N.º ${d.folio}`,d.vence,clp(saldo),estadoVencimiento(d,saldo,hoyChile())]};
    })} />
    {pagos.length > 0 && <><h3>Historial de pagos</h3><Tabla encabezados={["Fecha","Documento","Monto","Comprobante"]} filas={pagos.map(a => ({
      id:a.id,celdas:[a.fecha,documentos.find(d => d.id === a.documento)?.nombre,clp(a.monto),a.referencia]}))} /></>}
  </>;
}

function Saldos({ gestion, guardar }: GestionProps) {
  const opciones: [string,string][] = gestion.cuentas.map(c => [c.id,c.nombre]);
  const nombre = (id: string) => gestion.cuentas.find(c => c.id === id)?.nombre ?? id;
  return <>
    <p className="fine">Registra movimientos realizados entre cuentas. El disponible se calcula a partir del saldo ingresado, las reservas y los repartos registrados.</p>
    <Formulario seccion="cuentas" titulo="Registrar cuenta y saldo conciliado" guardar={guardar}>
      <Campo nombre="nombre" etiqueta="Nombre de la cuenta" />
      <Campo nombre="saldoInicial" etiqueta="Saldo conciliado" tipo="number" />
      <Campo nombre="reserva" etiqueta="Monto reservado" tipo="number" valor={0} />
    </Formulario>
    {opciones.length > 1 && <Formulario seccion="repartos" titulo="Registrar división o transferencia interna" guardar={guardar}>
      <Elegir nombre="origen" etiqueta="Cuenta de origen" opciones={opciones} />
      <Elegir nombre="destino" etiqueta="Cuenta de destino" opciones={opciones} />
      <Campo nombre="monto" etiqueta="Monto al primer destino" tipo="number" />
      <Elegir nombre="destinoDos" etiqueta="Segundo destino" opciones={opciones} opcional />
      <Campo nombre="montoDos" etiqueta="Monto al segundo destino" tipo="number" requerido={false} />
      <Campo nombre="referencia" etiqueta="Referencia de transferencia" />
    </Formulario>}
    <Tabla encabezados={["Cuenta","Saldo registrado","Reserva","Disponible"]} filas={gestion.cuentas.map(c => {
      const saldo = saldoCuenta(c,gestion.repartos);
      return {id:c.id,celdas:[c.nombre,clp(saldo),clp(c.reserva),clp(saldo-c.reserva)]};
    })} />
    {gestion.repartos.length > 0 && <><h3>Historial de repartos</h3><Tabla encabezados={["Fecha","Origen","Destinos","Referencia"]} filas={[...gestion.repartos].reverse().map(r => (
      {id:r.id,celdas:[r.fecha,nombre(r.origen),r.destinos.map(d => `${nombre(d.cuenta)} · ${clp(d.monto)}`).join(" / "),r.referencia]}))} /></>}
  </>;
}

export function PanelCami(props: VistaProps & { salir: () => Promise<void>; aviso: string }) {
  const [modulo, setModulo] = useState<Modulo | "inicio">("inicio");
  const [gestion, setGestion] = useState<GestionCami | null>(null);
  const [error, setError] = useState("");
  const [documentos, setDocumentos] = useState(false);
  const [pedidos, setPedidos] = useState(false);
  useEffect(() => {
    let vigente = true;
    api<GestionCami>("cami").then(d => { if (vigente) setGestion(d); })
      .catch(e => { if (vigente) setError(e.message); });
    return () => { vigente = false; };
  }, []);

  async function guardar(datos: object) {
    await api("cami", "POST", datos);
    try {
      setGestion(await api<GestionCami>("cami"));
      setError("");
      props.avisar("Registro guardado");
      await props.recargar();
    } catch {
      setError("El registro quedó guardado. Recarga la página para actualizar la vista.");
    }
  }

  return <div className="adm-wrap cami">
    <header className="adm-head cami-head">
      <div className="logo">REY<b>KED</b><small>Administración de Cami</small></div>
      <div className="btnrow">
        {props.datos.puedeGestionarAcceso && <a className="btn" href="/admin">Administración principal</a>}
        <button className="btn" onClick={props.salir}>Cerrar sesión</button>
      </div>
    </header>
    <Reposicion datos={props.datos} />
    <div className="cami-layout">
      <nav className="cami-nav" aria-label="Módulos de Cami">
        <button aria-current={modulo === "inicio" ? "page" : undefined} onClick={() => setModulo("inicio")}>Plan estratégico</button>
        {modulos.map(([id, titulo]) => <button key={id} aria-current={modulo === id ? "page" : undefined} onClick={() => setModulo(id)}>{titulo}</button>)}
      </nav>
      <section className="cami-contenido" aria-label={modulos.find(([id]) => id === modulo)?.[1] ?? "Plan estratégico"}>
        {error && <p className="err" role="alert">{error}</p>}
        {modulo === "inicio" && <>
          <h1>Plan estratégico</h1>
          <ol className="cami-fases">{planes.map(([titulo, descripcion]) => <li key={titulo}><b>{titulo}</b><span>{descripcion}</span></li>)}</ol>
          <div className="cami-modulos">{modulos.map(([id,titulo,descripcion]) => (
            <button key={id} onClick={() => setModulo(id)}><strong>{titulo}</strong><span>{descripcion}</span></button>
          ))}</div>
        </>}
        {modulo === "costos" && <Productos {...props} />}
        {modulo === "margen" && <><h1>IVA, margen y ganancia</h1><Margen datos={props.datos} gestion={gestion} /></>}
        {modulo === "caja" && <>
          <div className="btnrow"><button className="btn" onClick={() => setPedidos(p => !p)}>{pedidos ? "Volver al cierre" : "Ver cobros y pedidos"}</button></div>
          {pedidos ? <Pedidos {...props} /> : <Caja {...props} />}
        </>}
        {modulo !== "inicio" && ["comisiones","inventario","facturas","servicios","saldos"].includes(modulo) && <h1>{modulos.find(([id])=>id===modulo)?.[1]}</h1>}
        {modulo === "facturas" && <div className="btnrow"><button className="btn" onClick={() => setDocumentos(d => !d)}>{documentos ? "Volver a vencimientos" : "Ver boletas y facturas de pedidos"}</button></div>}
        {modulo === "facturas" && documentos && <Facturas {...props} />}
        {!gestion && !error && ["comisiones","inventario","facturas","servicios","saldos"].includes(modulo) && <p role="status">Cargando registros…</p>}
        {gestion && <>
          {modulo === "comisiones" && <Comisiones gestion={gestion} guardar={guardar} datos={props.datos} />}
          {modulo === "inventario" && <Inventario gestion={gestion} guardar={guardar} principal={props.datos.puedeGestionarAcceso} />}
          {modulo === "facturas" && !documentos && <Vencimientos gestion={gestion} guardar={guardar} datos={props.datos} />}
          {modulo === "servicios" && <Vencimientos gestion={gestion} guardar={guardar} datos={props.datos} servicios />}
          {modulo === "saldos" && <Saldos gestion={gestion} guardar={guardar} />}
        </>}
      </section>
    </div>
    <div className={"toast" + (props.aviso ? " on" : "")} role="status">{props.aviso}</div>
  </div>;
}
