import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authToken } from "@/lib/auth-token";

// Protection par mot de passe de la version en ligne.
// Active uniquement si la variable d'environnement APP_PASSWORD est définie (en local : pas de mot de passe).
export async function proxy(req: NextRequest) {
  const pwd = process.env.APP_PASSWORD;
  if (!pwd) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname === "/connexion") return NextResponse.next();
  const ok = req.cookies.get(AUTH_COOKIE)?.value === (await authToken(pwd));
  if (ok) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Non connecté." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/connexion";
  url.search = pathname !== "/" ? `?suite=${encodeURIComponent(pathname + req.nextUrl.search)}` : "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
