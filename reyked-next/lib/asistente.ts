import { catName, type Producto } from "@/data/productos";
import { STORE_ADDRESS, STORE_HOURS, WHATSAPP_NUMBER, CONTACT_EMAIL } from "./site";

export type Respuesta = { texto: string; items?: Producto[]; enlace?: [string,string]; contexto?: Producto[] };
export const limpiar = (t:string) => t.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase()
  .replace(/(\d+)\s*(?:lts?|litros?|l)\b/g,"$1l").replace(/(\d+)\s*x\s*(\d+)/g,"$1x$2")
  .replace(/[^a-z0-9]+/g," ").trim();

const ejemplos: [string,string,string,[string,string]?][] = [
  ["horario","horario|que horario tienen|a que hora abren|cuando cierran|horarios|atienden los sabados|hora de cierre|estan abiertos hoy|a que hora puedo ir|hasta que hora atienden", STORE_HOURS+". Si vienes en un feriado, confirma antes por WhatsApp."],
  ["local","son de concepcion|direccion|donde estan ubicados|donde queda el local|como llego|retirar en tienda|ubicacion|donde retiro|retiro","Puedes retirar en "+STORE_ADDRESS+". "+STORE_HOURS+".",["Envíos y retiro","/envios"]],
  ["despacho","envios|despachos|despacho a domicilio|cuanto cuesta el envio|hacen entregas|despachan a regiones|reparto|cuando llega mi pedido|envian a todo chile","Enviamos a todo Chile. Escríbenos por WhatsApp con tu comuna y los productos para confirmar cobertura, costo y plazo antes de comprar.",["Cómo recibir tu pedido","/envios"]],
  ["pagos","como puedo pagar|hacen facturas|formas de pago|como pago|tarjeta|pagar con transferencia|emiten facturas|boleta|factura","Coordinamos el medio de pago por WhatsApp. Si necesitas factura, avísanos al cotizar.",["Medios de pago","/envios"]],
  ["iva","los precios incluyen iva|iva incluido|valores netos","Los precios de la tienda incluyen IVA. En el carrito puedes ver el desglose.",["Ver carrito","/carrito"]],
  ["contacto","hablar con alguien|ejecutivo|persona|telefono|contacto|correo|whatsapp|vendedor|hablar con el equipo","Puedes hablar con el equipo por WhatsApp al "+WHATSAPP_NUMBER+" o escribir a "+CONTACT_EMAIL+".",["Contacto","/contacto"]],
  ["cambios","devolucion|garantia|como cambio un producto|cambios|falla|retracto","Para revisar tu caso, ten a mano el comprobante y el producto y contáctanos por WhatsApp.",["Cambios y devoluciones","/cambios"]],
  ["cotizar","necesito ayuda para cotizar|precio por mayor|compras al por mayor|cotizar por volumen|cotizacion|cotizar una lista|descuentos|cotizar","Envíanos por WhatsApp tu lista con formatos, cantidades y comuna. El equipo te confirmará precios y disponibilidad.",["Solicitar cotización","/contacto"]],
  ["empresa","que venden en reyked|me puedes contar sobre reyked|quienes son|que venden|que es reyked|hablame de reyked|que hace reyked|productos que ofrecen|rayked|catalogo","Somos una tienda de Concepción. Vendemos insumos de aseo, protección personal, seguridad vial, embalaje y equipamiento para empresas y hogares.",["Ver catálogo","/tienda"]],
  ["compra","como puedo comprar|como compro|como hacer un pedido|comprar en la pagina","Elige los productos en la tienda, agrégalos al carrito y revisa tu solicitud. El equipo coordina el pago y la entrega por WhatsApp.",["Ir a la tienda","/tienda"]],
  ["saludo","hola|buenas|buenos dias|buenas tardes|ayuda|como estas","¡Hola! Cuéntame qué buscas. Puedes indicarme el producto, formato o código."],
  ["gracias","gracias|muchas gracias|chao","¡Gracias por visitar Reyked! Si necesitas otra cosa, aquí estoy."],
];

// Clasificador de intención por vecino más cercano con vectores TF-IDF.
// Solo las respuestas de la tienda y el catálogo participan en la búsqueda.
const stop = new Set("a al en un el la las los con de del una es se me y son mi les lo para por que mi te su nos".split(" "));
const tokens = (s:string) => limpiar(s).split(" ").filter(t=>t && !stop.has(t));
const frases = ejemplos.flatMap(f => f[1].split("|").map(e => ({ f, v:new Set(tokens(e)) })));
const idf = new Map<string,number>();
for (const {v} of frases) for (const t of v) idf.set(t, (idf.get(t)??0)+1);
const peso = (t:string) => Math.log(1+frases.length / (idf.get(t)??1))**2;
const norma = (v:Set<string>) => Math.sqrt([...v].reduce((a,t)=>a+peso(t),0));
function intencion(q:string) {
  const v = new Set(tokens(q));
  const n = norma(v);
  let mejor: typeof ejemplos[number] | undefined;
  let max = 0.42;
  for (const f of frases) {
    const sim = [...f.v].reduce((s,t)=>s+(v.has(t)?peso(t):0),0)/(n*norma(f.v));
    if (sim > max) { max=sim; mejor=f.f; }
  }
  return mejor;
}

const raiz = (t:string) => t.length>3 ? t.replace(/s$/,"") : t;
const ignorar = new Set("necesito quiero tienen tiene hola hay cuanto cuanta cuantas cuantos sale salen vale valen precio precios stock queda quedan buscar busco comprar dame ver muestra muestrame cuesta cuestan el mas barato barata baratos baratas economico economica economicos economicas productos producto me favor disponible disponibles cotizar unidad unidades quiero saber cual cuales valor los algun alguna para tengo vende venden talla".split(" "));
export function conversar(pregunta:string, productos:Producto[], contexto:Producto[]=[]): Respuesta {
  const q = limpiar(pregunta);
  const faq = intencion(q);
  const respuesta = faq && {texto:faq[2], enlace:faq[3]};
  if (/\b(mezcl\w*|diluir|ingeri\w*|dosis|intoxic\w*|combin\w*)\b/.test(q)) return {texto:"Para instrucciones de uso revisa la etiqueta y la ficha de seguridad del fabricante. El equipo puede ayudarte a identificar la ficha de tu producto."};
  if (/\b(despacho|envios?|despachan|envian|entregas?)\b/.test(q)) {
    const f = ejemplos.find(f=>f[0]==="despacho")!;
    return {texto:f[2],enlace:f[3]};
  }
  if(respuesta && (faq?.[0]==="empresa" && /\b(reyked|rayked)\b/.test(q) || faq?.[0]==="cotizar" && q.includes("ayuda"))) return respuesta;
  const cantidad = q.match(/^(?:hola )?(?:necesito|quiero|busco|tienen) (\d+) (?:unidades de )?[a-z]/)?.[1];
  const palabras = tokens(q).filter(t=>!ignorar.has(t) && t!==cantidad).map(raiz);
  const menor = /\b(barat\w*|economic\w*|menor precio)\b/.test(q);
  const codigo = q.match(/\brk\s*\d+\b/)?.[0].replace(/ /g,"");
  const base = contexto.length && !codigo && (/^y\b/.test(q) || !palabras.length) ? contexto : productos;
  const candidatos = base.map(p => {
    const nombre = tokens(p.n).map(raiz);
    const extra = tokens(p.s+" "+catName(p.c)).map(raiz);
    const puntaje = palabras.reduce((a,t)=>a+(nombre.includes(t)?3:extra.includes(t)?1:0),0);
    const coincide = palabras.every(t=>nombre.includes(t)||extra.includes(t));
    return {p, puntaje, coincide};
  }).filter(x=>codigo ? x.p.code.toLowerCase()===codigo : x.coincide && (palabras.length || (base===contexto && /precio|stock|cuant|barat|econom|disponib/.test(q))));
  candidatos.sort((a,b)=>Number(b.p.stock>0)-Number(a.p.stock>0) ||
    (menor ? (a.p.p||Infinity)-(b.p.p||Infinity) : b.puntaje-a.puntaje) || b.p.stock-a.p.stock);
  if (candidatos.length) {
    const lista = candidatos.map(x=>x.p);
    return {texto:cantidad ? "Te muestro el precio unitario y el stock. Revisa que la presentación te sirva para la cantidad que necesitas." : menor ? "Primero te muestro las opciones disponibles de menor precio por presentación." :
      lista.length>3 ? "Encontré "+lista.length+" opciones. Estas son las primeras tres. Puedes precisar marca, tamaño o pedir la más barata." :
      "Esto figura en la tienda. Los precios incluyen IVA.", items:lista.slice(0,3), contexto:lista};
  }
  if (respuesta && !codigo && !(faq?.[0]==="saludo" && palabras.length>1) && !(faq?.[0]==="empresa" && palabras.length && !/reyked|rayked|quienes|catalogo|ofrecen/.test(q))) return respuesta;
  return {texto:"No encontré una coincidencia segura. Prueba con el nombre o el código RK del producto. También puedes consultar directamente al equipo.",enlace:["Explorar la tienda","/tienda"]};
}
