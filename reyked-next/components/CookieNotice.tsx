"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { COOKIES_NOTICE_KEY, COOKIES_PATH } from "@/lib/legal";

const changeEvent = "reyked-cookie-notice-change";
let dismissedForVisit = false;

function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

function noticeVisible() {
  try {
    return !dismissedForVisit && localStorage.getItem(COOKIES_NOTICE_KEY) !== "dismissed";
  } catch {
    return !dismissedForVisit;
  }
}

function dismissNotice() {
  try {
    localStorage.setItem(COOKIES_NOTICE_KEY, "dismissed");
  } catch {
    dismissedForVisit = true;
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function CookieNotice() {
  const visible = useSyncExternalStore(subscribe, noticeVisible, () => false);
  if (!visible) return null;

  return (
    <aside className="cookie-notice" aria-label="Aviso sobre almacenamiento del navegador">
      <strong>Almacenamiento del sitio</strong>
      <p>Guardamos el carrito y el resumen del pedido en tu navegador. <Link href={COOKIES_PATH}>Política de cookies</Link></p>
      <button className="btn primary" type="button" onClick={dismissNotice}>Entendido</button>
    </aside>
  );
}
