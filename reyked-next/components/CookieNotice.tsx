"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { COOKIES_NOTICE_KEY, COOKIES_PATH } from "@/lib/legal";

type Choice = "analytics" | "necessary";
const changed = "reyked-cookie-choice";
let temporary: Choice | null = null;
const container = "GTM-MZD73DT5";

function subscribe(callback: () => void) {
  window.addEventListener(changed, callback);
  window.addEventListener("storage", callback);
  window.addEventListener("pageshow", callback);
  return () => {
    window.removeEventListener(changed, callback);
    window.removeEventListener("storage", callback);
    window.removeEventListener("pageshow", callback);
  };
}

function read(): Choice | null {
  if (temporary) return temporary;
  try {
    const saved = localStorage.getItem(COOKIES_NOTICE_KEY);
    return saved === "analytics" || saved === "necessary" ? saved : null;
  } catch {
    return null;
  }
}

function useChoice() {
  return useSyncExternalStore(subscribe, read, () => null);
}

function save(choice: Choice) {
  try {
    localStorage.setItem(COOKIES_NOTICE_KEY, choice);
    temporary = null;
  } catch {
    temporary = choice;
  }
  window.dispatchEvent(new Event(changed));
}

declare global {
  interface Window { dataLayer?: unknown[]; }
}

// Google reads gtag commands as arguments objects on the standard data layer.
function gtag(..._command: unknown[]) {
  (window.dataLayer ??= []).push(arguments);
}

const adsDenied = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };

function clearAnalyticsCookies() {
  for (const item of document.cookie.split(";")) {
    const name = item.trim().split("=")[0];
    if (!/^(_ga($|_)|_gid$|_gat($|_))/.test(name)) continue;
    for (const domain of ["", "; Domain=" + location.hostname, "; Domain=reyked.cl"]) {
      document.cookie = name + "=; Max-Age=0; Path=/" + domain;
    }
  }
}

export function CookieNotice() {
  const choice = useChoice();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || read()) return;
    if (pathname === COOKIES_PATH && window.location.hash === "#preferencias") return;
    dialog.showModal();
    return () => dialog.close();
  }, [choice, pathname]);

  useEffect(() => {
    // Read the browser value here too, since the server snapshot is undecided.
    const accepted = read() === "analytics";
    const script = document.getElementById("reyked-google-container");
    if (!accepted && script) {
      gtag("consent", "update", { analytics_storage: "denied", ...adsDenied });
      clearAnalyticsCookies();
      window.location.reload();
      return;
    }
    if (!accepted || script || /^\/(admin|checkout|pedido|contacto)(\/|$)/.test(pathname)) return;
    gtag("consent", "default", { analytics_storage: "denied", ...adsDenied });
    gtag("set", "ads_data_redaction", true);
    gtag("set", "allow_google_signals", false);
    gtag("set", "allow_ad_personalization_signals", false);
    gtag("consent", "update", { analytics_storage: "granted", ...adsDenied });
    window.dataLayer!.push({ "gtm.start": Date.now(), event: "gtm.js" });
    const tag = document.createElement("script");
    tag.id = "reyked-google-container";
    tag.async = true;
    tag.referrerPolicy = "origin";
    tag.src = "https://www.googletagmanager.com/gtm.js?id=" + container;
    document.head.appendChild(tag);
  }, [choice, pathname]);

  if (choice) return null;
  return (
    <dialog
      ref={dialogRef}
      className="cookie-notice"
      aria-labelledby="cookie-title"
      aria-describedby="cookie-description"
      onCancel={(event) => { event.preventDefault(); save("necessary"); }}
    >
      <h2 id="cookie-title" tabIndex={-1} autoFocus>¿Aceptas las cookies de analítica?</h2>
      <p id="cookie-description">Las cookies necesarias permiten usar el carrito. Si aceptas la analítica, podremos saber qué productos se visitan más. Tú eliges.</p>
      <div className="cookie-actions">
        <button className="btn" type="button" onClick={() => save("necessary")}>Solo necesarias</button>
        <button className="btn" type="button" onClick={() => save("analytics")}>Aceptar analítica</button>
      </div>
      <Link href={COOKIES_PATH + "#preferencias"} onNavigate={() => dialogRef.current?.close()}>
        Ver política de cookies y preferencias
      </Link>
    </dialog>
  );
}

export function CookiePreferences() {
  const choice = useChoice();
  const [message, setMessage] = useState("");
  function choose(value: Choice) {
    save(value);
    setMessage("Guardamos tu elección para este navegador.");
  }
  return (
    <section id="preferencias">
      <h2>Tus preferencias</h2>
      <p>Analítica de visitas: <strong>{choice === "analytics" ? "aceptada" : choice === "necessary" ? "rechazada" : "pendiente de tu elección"}</strong>. Publicidad: <strong>desactivada</strong>.</p>
      <div className="cookie-actions">
        <button className="btn" type="button" aria-pressed={choice === "necessary"} onClick={() => choose("necessary")}>Solo necesarias</button>
        <button className="btn" type="button" aria-pressed={choice === "analytics"} onClick={() => choose("analytics")}>Aceptar analítica</button>
      </div>
      <span role="status">{message}</span>
    </section>
  );
}
