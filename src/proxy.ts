import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authToken } from "@/lib/auth-token";
import { rolePasswords, canOpen, ROLE_HEADER, type Role } from "@/lib/roles";

// Protection par mot de passe de la version en ligne, avec un mot de passe par profil (titulaire, adjoint, préparateur).
// Active uniquement si la variable d'environnement APP_PASSWORD est définie (en local : pas de mot de passe, profil titulaire).
async function roleFromCookie(v: string | undefined): Promise<Role | null> {
  if (!v) return null;
  const [role, tok] = v.includes(".") ? (v.split(".", 2) as [string, string]) : ["titulaire", v];
  for (const [r, pwd] of rolePasswords()) if (r === role && tok === (await authToken(pwd))) return r;
  return null;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const headers = new Headers(req.headers);
  headers.delete(ROLE_HEADER);
  if (!process.env.APP_PASSWORD) {
    headers.set(ROLE_HEADER, "titulaire");
    return NextResponse.next({ request: { headers } });
  }
  if (pathname === "/connexion") return NextResponse.next({ request: { headers } });
  const role = await roleFromCookie(req.cookies.get(AUTH_COOKIE)?.value);
  if (role) {
    if (!canOpen(role, pathname)) {
      if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Accès réservé." }, { status: 403 });
      const url = req.nextUrl.clone();
      url.pathname = role === "preparateur" ? "/plan-promo" : "/";
      url.search = "";
      return NextResponse.redirect(url);
    }
    if (role === "preparateur" && pathname === "/") {
      const url = req.nextUrl.clone();
      url.pathname = "/plan-promo";
      return NextResponse.redirect(url);
    }
    headers.set(ROLE_HEADER, role);
    return NextResponse.next({ request: { headers } });
  }
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Non connecté." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/connexion";
  url.search = pathname !== "/" ? `?suite=${encodeURIComponent(pathname + req.nextUrl.search)}` : "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.png|icon.png).*)"],
};
