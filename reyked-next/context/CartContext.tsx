"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { P, aplicarInventario, aplicarPrecio, comprable, type Producto } from "@/data/productos";
import { desglosarProductos } from "@/lib/iva";

const KEY = "reyked-cart";

type Cart = Record<string, number>;

interface ToastState {
  msg: string;
  link: boolean;
  on: boolean;
}

interface CartCtx {
  cart: Cart;
  productos: Producto[];
  productoPorId: Record<string, Producto>;
  /** true cuando el carrito ya se leyó de localStorage (evita redirigir por un carrito "vacío" transitorio). */
  ready: boolean;
  totals: ReturnType<typeof desglosarProductos<{ producto: Producto; p: number; q: number }>> & { n: number };
  add: (id: string, n?: number) => void;
  setQty: (id: string, q: number) => void;
  clear: () => void;
  toast: ToastState;
  notify: (msg: string, link?: boolean) => void;
  /** Cambia cada vez que el contador del carrito debe "rebotar". */
  bumpKey: number;
  bump: () => void;
}

const Ctx = createContext<CartCtx | null>(null);

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart debe usarse dentro de <CartProvider>");
  return c;
}

export function CartProvider({ children, precios, stock }: { children: React.ReactNode; precios: Record<string, number>; stock: Record<string, number> }) {
  const productos = useMemo(() => P.map(p => aplicarInventario(aplicarPrecio(p, precios), stock)), [precios, stock]);
  const productoPorId = useMemo(() => Object.fromEntries(productos.map(p => [p.id, p])), [productos]);
  const [cart, setCart] = useState<Cart>({});
  const [loaded, setLoaded] = useState(false);
  const [bumpKey, setBumpKey] = useState(0);
  const [toast, setToast] = useState<ToastState>({ msg: "", link: false, on: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Carga desde localStorage tras montar (evita desajustes de hidratación).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const o = JSON.parse(raw) as Record<string, unknown>;
        const next: Cart = {};
        for (const k of Object.keys(o)) {
          const q = Number(o[k]);
          const p = productoPorId[k];
          if (p && comprable(p) && q > 0) next[k] = Math.min(999, p.stock, q | 0);
        }
        setCart(next);
      }
    } catch {
      /* sin almacenamiento o JSON inválido */
    }
    setLoaded(true);
  }, [productoPorId]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(cart));
    } catch {
      /* sin almacenamiento */
    }
  }, [cart, loaded]);

  const add = useCallback((id: string, n = 1) => {
    const producto = productoPorId[id];
    if (!producto || !comprable(producto)) return;
    const max = Math.min(999, producto.stock);
    setCart((c) => ({ ...c, [id]: Math.min(max, (c[id] || 0) + n) }));
  }, [productoPorId]);

  const setQty = useCallback((id: string, q: number) => {
    setCart((c) => {
      const next = { ...c };
      if (q <= 0) delete next[id];
      else next[id] = Math.min(999, productoPorId[id]?.stock ?? 0, q);
      return next;
    });
  }, [productoPorId]);

  const clear = useCallback(() => setCart({}), []);

  const notify = useCallback((msg: string, link = false) => {
    setToast({ msg, link, on: true });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast((t) => ({ ...t, on: false })), 2800);
  }, []);

  const bump = useCallback(() => setBumpKey((k) => k + 1), []);

  const totals = useMemo(() => {
    const items = Object.entries(cart).map(([id, q]) => {
      const producto = productoPorId[id];
      return { producto, p: producto.p, q };
    });
    return { ...desglosarProductos(items), n: items.reduce((n, item) => n + item.q, 0) };
  }, [cart, productoPorId]);

  const value = useMemo(
    () => ({ cart, productos, productoPorId, ready: loaded, totals, add, setQty, clear, toast, notify, bumpKey, bump }),
    [cart, productos, productoPorId, loaded, totals, add, setQty, clear, toast, notify, bumpKey, bump],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
