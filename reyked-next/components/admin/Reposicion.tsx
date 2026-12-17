"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Conversacion } from "../Conversacion";
import { limpiar, type Respuesta } from "@/lib/asistente";
import { fechaChile } from "@/lib/operacion";
import { P, productoPorId, aplicarInventario, aplicarPrecio } from "@/data/productos";
import type { Revision } from "@/lib/reposicion";
import type { DatosAdmin } from "@/lib/tipos";
import { api, clp } from "./api";

function consultar(pregunta:string, datos:DatosAdmin, revision:Revision|null):Respuesta|undefined {
  const q=limpiar(pregunta);
  if (/\b(repon\w*|reposicion|falt\w*|escas\w*|agotad\w*|agotarse|stock bajo|alerta\w*|inventario|quiebre\w*)\b/.test(q)) {
    if(!revision) return {texto:"Todavía no hay una revisión disponible. Revisa la conexión del panel."};
    const lista = revision.riesgos.filter(r=>r.contado && (!q.includes("agotados") || r.unidades<=0));
    const destacados = lista.slice(0,5).map(r=>productoPorId[r.id].code+" · "+productoPorId[r.id].n+" ("+r.unidades+" uds.)");
    const verificar = revision.riesgos.filter(r=>!r.contado).length;
    return {texto:[revision.errorHoja?"Hay un error de sincronización. Uso los últimos datos disponibles.":"",
      lista.length ? "Productos con conteo y alerta: "+lista.length+". Revisa primero estos códigos." : "Sin alertas de ese tipo entre los productos con conteo.",
      ...destacados, verificar ? "También hay "+verificar+" alertas sin conteo físico. Confirma esas cantidades en Inventario." : ""].filter(Boolean).join("\n")};
  }
  if (/\b(pendientes?|por cobrar|sin pagar)\b/.test(q)) {
    const activos=datos.pedidos.filter(p=>p.estado!=="Cancelado");
    const pagos=activos.filter(p=>p.pago==="Pendiente");
    return {texto:"Pedidos por confirmar: "+activos.filter(p=>p.estado==="Pendiente").length+".\nPedidos con pago pendiente: "+pagos.length+" por "+clp(pagos.reduce((a,p)=>a+p.total,0))+". Un pedido puede figurar en ambos grupos."};
  }
  if (/\b(ventas?|vend\w*|ingresos|cobros|recaud\w*|facturamos)\b/.test(q)) {
    const hoy = fechaChile();
    const top = /mas vend|ranking/.test(q);
    const periodo = q.includes("hoy")?"hoy":q.includes("mes")?"este mes":top||q.includes("total")?"en todo el registro":"hoy";
    if (/ayer|semana|ano|anterior|pasad|\d/.test(q)) return {texto:"Puedo consultar las ventas de hoy, de este mes o el total registrado."};
    const cobrados=datos.pedidos.filter(p=>p.pago==="Pagado" && p.estado!=="Cancelado" &&
      fechaChile(p.pagadoEn||p.fecha).startsWith(periodo==="hoy"?hoy:periodo==="este mes"?hoy.slice(0,7):""));
    if(!cobrados.length) return {texto:"No hay pedidos pagados "+periodo+" en este panel."};
    if(!top) return {texto:"Según los pedidos pagados "+periodo+", se cobraron "+clp(cobrados.reduce((a,p)=>a+p.total,0))+" en "+cobrados.length+" pedidos. Excluí los cancelados."};
    const unidades = new Map<string,number>();
    for(const p of cobrados) for(const i of p.items) unidades.set(i.id,(unidades.get(i.id)??0)+i.q);
    return {texto:"Unidades en pedidos pagados "+periodo+"\n"+[...unidades].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,n])=>(productoPorId[id]?.n??id)+" · "+n).join("\n")};
  }
}

export function Reposicion({datos}:{datos:DatosAdmin}) {
  const [revision,setRevision]=useState<Revision|null>(null);
  const [filtro,setFiltro]=useState("todos");
  const [q,setQ]=useState("");
  const [error,setError]=useState("");
  const [aviso,setAviso]=useState("");
  const [version,setVersion]=useState(0);
  const [guardando,setGuardando]=useState(false);
  useEffect(()=>{
    let vigente=true, consultando=false;
    async function revisar(){
      if(document.hidden||consultando) return;
      consultando=true;
      try{
        const r=await api<Revision>("reposicion");
        if(vigente){setRevision(r);setError("");}
      }catch{if(vigente){setRevision(null);setError("No se pudieron revisar las existencias. Actualiza el panel.");}}
      finally{consultando=false;}
    }
    void revisar();
    const timer=setInterval(revisar,60000);
    document.addEventListener("visibilitychange",revisar);
    return ()=>{vigente=false;clearInterval(timer);document.removeEventListener("visibilitychange",revisar);};
  },[datos,version]);
  async function guardar(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const d=new FormData(e.currentTarget);
    setGuardando(true);
    try{
      await api("reposicion","PUT",{minimo:Number(d.get("minimo")),dias:Number(d.get("dias"))});
      setVersion(n=>n+1);setAviso("Preferencias guardadas para ambos paneles.");
    }catch{setAviso("No se guardaron las preferencias. Intenta nuevamente.");}
    finally{setGuardando(false);}
  }
  const riesgos=revision?.riesgos??[];
  const contados=riesgos.filter(r=>r.contado);
  const agotados=contados.filter(r=>r.unidades<=0).length;
  const filas=riesgos.filter(r=>{
    const p=productoPorId[r.id];
    return (filtro==="todos"|| (filtro==="sin"?!r.contado:r.contado && (filtro==="agotados"?r.unidades<=0:r.unidades>0))) &&
      limpiar(p.code+" "+p.n).includes(limpiar(q));
  });
  const resumen = [
    "Reyked · Reposición al "+fechaChile(),
    "Con conteo registrado: "+agotados+" agotados y "+(contados.length-agotados)+" en riesgo.",
    ...contados.slice(0,6).map(r=>productoPorId[r.id].code+" · "+productoPorId[r.id].n+" · "+Math.max(0,r.unidades)+" uds."),
    contados.length>6?"Otros "+(contados.length-6)+" productos con alerta.":"",
    "Alertas por verificar sin conteo: "+(riesgos.length-contados.length)+".",
    "Detalle en https://www.reyked.cl/admin"
  ].filter(Boolean).join("\n");
  const politica=revision?.politica;
  const productos=P.map(p=>aplicarInventario(aplicarPrecio(p,datos.precios),revision?.stock??datos.stock));
  return <>
    <Conversacion productos={productos} interno={q=>consultar(q,datos,revision)}/>
    {error && <p className="err" role="alert">{error}</p>}
    {revision?.errorHoja && <p className="err" role="alert">Google Sheets no se actualizó. Se muestra el último stock disponible. {revision.errorHoja}</p>}
    {politica && <details className="rk-alertas">
      <summary><strong>Reposición</strong> <span role="status">{contados.length-agotados} en riesgo · {agotados} agotados con conteo · {riesgos.length-contados.length} por verificar</span></summary>
      <div>
        <p>Los avisos se revisan cada minuto con el panel visible. El pronóstico pondera las salidas de los últimos 28 días y da más peso a las recientes. Requiere salidas en dos días distintos. Los conteos de la planilla actualizan el saldo, pero no cuentan como ventas.</p>
        {!revision?.errorHoja && !!riesgos.length && <div className="rk-compartir">
          <strong>Compartir resumen por WhatsApp</strong>
          <p>Elige a quién avisar y confirma el envío en WhatsApp. Solo se detallan productos con conteo registrado.</p>
          <div className="btnrow">{revision?.destinos.length ? revision.destinos.map(d=>
            <a className="btn" key={d.nombre} rel="noreferrer" target="_blank" href={"https://wa.me/"+d.telefono+"?text="+encodeURIComponent(resumen)}>{d.nombre} ↗</a>
          ) : <a className="btn" rel="noreferrer" target="_blank" href={"https://wa.me/?text="+encodeURIComponent(resumen)}>Elegir contacto</a>}</div>
        </div>}
        <form className="adm-grid-form" onSubmit={guardar} key={politica.minimo+"-"+politica.dias}>
          <label className="f">Avisar con estas unidades o menos<input name="minimo" type="number" required min="0" max="1000000" defaultValue={politica.minimo}/></label>
          <label className="f">Días de cobertura o menos<input name="dias" type="number" required min="1" max="90" defaultValue={politica.dias}/></label>
          <button type="submit" className="btn" disabled={guardando}>Guardar para ambos paneles</button>
        </form>
        <p role="status">{aviso}</p>
        <div className="adm-grid-form">
          <label className="f">Mostrar<select value={filtro} onChange={e=>setFiltro(e.target.value)}>
            <option value="todos">Todas las alertas</option><option value="riesgo">En riesgo con conteo</option>
            <option value="agotados">Agotados con conteo</option><option value="sin">Por verificar sin conteo</option>
          </select></label>
          <label className="f">Buscar alerta<input type="search" value={q} placeholder="Producto o SKU" onChange={e=>setQ(e.target.value)}/></label>
          <button type="button" className="btn" onClick={()=>setVersion(n=>n+1)}>Revisar ahora</button>
        </div>
        {filas.length ? <div className="adm-scroll"><table className="adm-tbl">
          <thead><tr>{["SKU","Producto","Stock","Cobertura estimada","Motivo","Conteo"].map(t=><th key={t}>{t}</th>)}</tr></thead>
          <tbody>{filas.map(r=><tr key={r.id}><td>{productoPorId[r.id].code}</td><td>{productoPorId[r.id].n}</td><td>{r.unidades}</td>
            <td>{r.unidades<=0?"—":r.dias===null?"Sin historial suficiente":r.dias+" días"}</td><td>{r.estado}</td><td>{r.contado?"Registrado":"Por verificar"}</td></tr>)}</tbody>
        </table></div> : <p>Sin alertas para esta selección.</p>}
      </div>
    </details>}
  </>;
}
