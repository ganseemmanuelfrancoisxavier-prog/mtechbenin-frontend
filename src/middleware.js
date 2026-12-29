import { NextResponse } from "next/server";
import { MAINTENANCE, cheminOuvertPendantMaintenance } from "@/lib/maintenance";

// L’entrée privée ouvre une session de navigation courte. L’authentification
// administrateur et les contrôles de l’API restent nécessaires.
const GATE_COOKIE = "mtech_admin_gate";
const GATE_SECONDS = 8 * 60 * 60;
const encoder = new TextEncoder();

async function gateKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function makeGate(secret) {
  const expires = String(Math.floor(Date.now() / 1000) + GATE_SECONDS);
  const signature = await crypto.subtle.sign("HMAC", await gateKey(secret), encoder.encode(expires));
  const hex = Array.from(new Uint8Array(signature), b => b.toString(16).padStart(2, "0")).join("");
  return expires + "." + hex;
}

async function validGate(value, secret) {
  if (!secret || !value) return false;
  const match = /^(\d{10})\.([a-f0-9]{64})$/.exec(value);
  if (!match || Number(match[1]) <= Math.floor(Date.now() / 1000)) return false;
  try {
    const signature = Uint8Array.from(match[2].match(/../g), x => parseInt(x, 16));
    return await crypto.subtle.verify("HMAC", await gateKey(secret), signature, encoder.encode(match[1]));
  } catch { return false; }
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;
  const secret = process.env.ADMIN_ENTRY_SECRET;
  if (secret && pathname === "/acces-" + secret) {
    const response = NextResponse.redirect(new URL("/admin/login", request.url));
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.cookies.set(GATE_COOKIE, await makeGate(secret), {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/", maxAge: GATE_SECONDS,
    });
    return response;
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!(await validGate(request.cookies.get(GATE_COOKIE)?.value, secret))) {
      return new NextResponse("Not Found", {
        status: 404, headers: { "Cache-Control": "no-store" },
      });
    }
  }


  // ── Maintenance ───────────────────────────────────────────────────────────
  //
  // Traitée AVANT l'authentification admin, et dans le middleware plutôt que
  // dans un composant : la redirection se décide côté serveur, avant que la
  // moindre page de boutique ne soit rendue. Le garde client
  // (`MaintenanceGuard`) laissait s'afficher un écran de boutique complet le
  // temps d'interroger l'API — et n'affichait rien du tout quand l'API ne
  // répondait pas.
  if (MAINTENANCE && !cheminOuvertPendantMaintenance(pathname)) {
    return NextResponse.redirect(new URL("/maintenance", request.url));
  }

  // On protège uniquement les routes /admin
  // sauf /admin/login qui est la page de connexion
  if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
    const isAuth = request.cookies.get("mtechbenin_admin_auth");

    if (!isAuth) {
      // Redirige vers login avec l'URL d'origine en paramètre
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("from", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  // Le filtre ne couvrait que `/admin` : il devait désormais voir TOUTES les
  // pages pour pouvoir les rediriger. Sont exclus les fichiers servis tels
  // quels — sans cette exclusion, le CSS, les polices et les images de la page
  // de maintenance seraient eux-mêmes redirigés vers elle, et l'écran
  // s'afficherait nu.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|workbox-.*|icons/|images/|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|mp4|webm|woff|woff2|ttf|txt|xml|json)$).*)",
  ],
};
