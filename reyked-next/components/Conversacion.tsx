"use client";
import Link from "next/link";
import { useRef, useState, useEffect } from "react";
import type { Producto } from "@/data/productos";
import { conversar, type Respuesta } from "@/lib/asistente";
import { clp, conIva } from "@/lib/format";
import { WHATSAPP_URL } from "@/lib/site";
import { useCart } from "@/context/CartContext";

export function ChatTienda(){
  const {productos} = useCart();
  return <Conversacion productos={productos} />;
}

export function Conversacion({productos, interno}:{productos:Producto[]; interno?:(q:string)=>Respuesta|undefined}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const contexto = useRef<string[]>([]);
  const [mensajes,setMensajes]=useState<{q:string;r:Respuesta}[]>([]);
  const titulo = interno ? "Asistente interno" : "Ayuda de Reyked";
  const sugerencias = interno ? ["¿Qué debo reponer?", "Ventas de hoy", "Productos más vendidos", "Pedidos pendientes"] :
    ["Guantes de nitrilo","Horarios","Despacho","Cotizar por volumen"];
  function preguntar(valor:string) {
    const q = valor.trim();
    if(!q) return;
    const r = interno?.(q) ?? conversar(q, productos, productos.filter(p=>contexto.current.includes(p.id)));
    if(r.contexto) contexto.current=r.contexto.map(p=>p.id);
    setMensajes(prev=>[...prev.slice(-19),{q,r:{...r,contexto:undefined}}]);
    if(entrada.current) {entrada.current.value="";entrada.current.focus();}
  }
  useEffect(()=>{if(lista.current) lista.current.scrollTop=lista.current.scrollHeight;},[mensajes]);
  return <>
    <button type="button" className="rk-chat-abrir" aria-haspopup="dialog" aria-label={titulo} onClick={()=>{dialogo.current?.showModal();entrada.current?.focus();}}>
      <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17a8 8 0 0 1-2-5V9a7 7 0 0 1 7-7h4a7 7 0 0 1 7 7v3a7 7 0 0 1-7 7h-4l-6 3zM8 8h8M8 13h5"/></svg>
      <span>{interno?"Asistente":"Ayuda"}</span>
    </button>
    <dialog ref={dialogo} className="rk-chat" aria-label={titulo} onClick={e=>{if(e.target===dialogo.current) dialogo.current.close()}}>
      <div className="rk-chat-cuerpo">
        <header><strong>{titulo}</strong><button type="button" aria-label="Cerrar chat" onClick={()=>dialogo.current?.close()}>×</button></header>
        <div className="rk-chat-lista" ref={lista} role="log" aria-live="polite">
          <p>{interno?"Pregúntame por reposición, pedidos, ventas o productos. Consulto los datos del panel.":"¡Hola! Soy el asistente automático de Reyked. ¿Qué producto necesitas? También puedo ayudarte con retiros y despachos."}</p>
          <div className="rk-ideas">{sugerencias.map(s=><button type="button" key={s} onClick={()=>preguntar(s)}>{s}</button>)}</div>
          {mensajes.map(({q,r},i)=><div key={i}>
            <p className="rk-pregunta">{q}</p>
            <div className="rk-respuesta">{r.texto}
              {r.items?.map(p=><Link key={p.id} href={"/producto/"+p.id} onClick={()=>dialogo.current?.close()}>
                <strong>{p.n}</strong><br/>{p.p>0?clp(conIva(p.p))+" con IVA":"Cotizar"} · {p.stock>0?p.stock+" en stock":"Agotado"}
              </Link>)}
              {r.enlace && <Link href={r.enlace[1]} onClick={()=>dialogo.current?.close()}>{r.enlace[0]} →</Link>}
            </div>
          </div>)}
        </div>
        <form onSubmit={e=>{e.preventDefault();preguntar(entrada.current?.value??"")}}>
          <input autoComplete="off" ref={entrada} aria-label="Tu pregunta" placeholder="Escribe tu pregunta…" maxLength={240} required />
          <button type="submit">Enviar</button>
        </form>
        <footer>{!interno && <a href={WHATSAPP_URL} target="_blank" rel="noopener">Hablar por WhatsApp ↗</a>}
          <button type="button" onClick={()=>{contexto.current=[];setMensajes([]);if(entrada.current) entrada.current.value=""}}>Borrar chat</button>
        </footer>
      </div>
    </dialog>
  </>;
}
