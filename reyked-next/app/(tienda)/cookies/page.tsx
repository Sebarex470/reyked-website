import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { COOKIES_NOTICE_KEY, COOKIES_PATH, PRIVACY_PATH } from "@/lib/legal";
import { KEY_COMPROBANTE } from "@/lib/pedido-local";

const title = "Política de cookies";

export const metadata: Metadata = {
  title,
  description: "Cookies y almacenamiento local que utiliza la tienda Reyked.",
  alternates: { canonical: COOKIES_PATH },
};

export default function CookiesPage() {
  return (
    <LegalPage title={title}>
      <section>
        <h2>Qué guarda el sitio</h2>
        <p>La tienda utiliza almacenamiento funcional para mantener tu carrito y mostrar el resumen del pedido. La cookie de inicio de sesión se usa al entrar al panel de administración.</p>
        <dl className="info legal-identity">
          <div><dt>Carrito · reyked-cart</dt><dd>Guarda productos y cantidades en el almacenamiento local del navegador hasta que se borren los datos del sitio o se vacíe el carrito.</dd></div>
          <div><dt>Resumen del pedido · {KEY_COMPROBANTE}</dt><dd>Guarda el último resumen y los datos ingresados para mostrarlo en la misma pestaña. Normalmente termina al cerrar esa pestaña.</dd></div>
          <div><dt>Aviso · {COOKIES_NOTICE_KEY}</dt><dd>Recuerda en tu navegador que cerraste este aviso.</dd></div>
          <div><dt>Sesión de administración · rk_admin</dt><dd>Mantiene iniciada la sesión del panel durante un máximo de ocho horas o hasta que se cierre la sesión.</dd></div>
        </dl>
        <p>La tienda no instala cookies de analítica ni publicidad. Cuando abres enlaces externos, como WhatsApp o redes sociales, esos servicios pueden aplicar sus propias políticas.</p>
      </section>
      <section>
        <h2>Cómo borrar estos datos</h2>
        <p>Puedes borrar los datos de <strong>reyked.cl</strong> desde la configuración de privacidad de tu navegador. Al hacerlo, se perderán el carrito guardado y el resumen local del pedido, y volverás a ver el aviso. Para más información sobre los datos de los pedidos, consulta nuestra <Link href={PRIVACY_PATH}>Política de privacidad</Link>.</p>
      </section>
    </LegalPage>
  );
}
