import { Suspense } from "react";
import { CartProvider } from "@/context/CartContext";
import { TopBar } from "@/components/TopBar";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CookieNotice } from "@/components/CookieNotice";
import { Toast } from "@/components/Toast";
import { Reveal } from "@/components/Reveal";
import { ChatTienda } from "@/components/Conversacion";
import "./tienda.css";

import { inventarioPublico } from "@/lib/server/inventario";
import { preciosPublicos } from "@/lib/server/precios";

export const dynamic = "force-dynamic";

export default async function TiendaLayout({ children }: { children: React.ReactNode }) {
  const [precios, stock] = await Promise.all([preciosPublicos(), inventarioPublico()]);
  return (
    <CartProvider precios={precios} stock={stock}>
      <TopBar />
      <Suspense fallback={<header className="main"><div className="wrap hd" style={{ minHeight: 60 }} /></header>}>
        <Header />
      </Suspense>
      <main id="view" tabIndex={-1}>{children}</main>
      <Footer />
      <CookieNotice />
      <ChatTienda />
      <Toast />
      <Reveal />
    </CartProvider>
  );
}
