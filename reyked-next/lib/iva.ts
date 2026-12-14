import { IVA } from "@/data/productos";

export function calcularIva(neto: number) {
  return Math.round(neto * IVA);
}

export function desglosarProductos<T extends { p: number; q: number }>(items: T[]) {
  let sub = 0;
  let iva = 0;
  const lineas = items.map((item) => {
    const neto = item.p * item.q;
    sub += neto;
    // El redondeo acumulado reparte las diferencias de un peso sin alterar el IVA del pedido.
    const ivaAcumulado = calcularIva(sub);
    const ivaLinea = ivaAcumulado - iva;
    iva = ivaAcumulado;
    return { ...item, neto, iva: ivaLinea, total: neto + ivaLinea };
  });
  return { lineas, sub, iva, total: sub + iva };
}
