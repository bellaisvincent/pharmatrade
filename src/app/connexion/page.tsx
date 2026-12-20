import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { Lock } from "lucide-react";
import { AUTH_COOKIE, authToken } from "@/lib/auth-token";
import { rolePasswords } from "@/lib/roles";

async function login(fd: FormData) {
  "use server";
  const pwd = process.env.APP_PASSWORD;
  const suite = String(fd.get("suite") || "/");
  const dest = suite.startsWith("/") && !suite.startsWith("//") ? suite : "/";
  if (!pwd) redirect(dest);
  // le mot de passe saisi désigne le profil (titulaire, adjoint ou préparateur)
  const typed = String(fd.get("password") ?? "");
  const match = rolePasswords().find(([, p]) => p === typed);
  if (!match) redirect(`/connexion?erreur=1&suite=${encodeURIComponent(dest)}`);
  const [role, rpwd] = match!;
  (await cookies()).set(AUTH_COOKIE, `${role}.${await authToken(rpwd)}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  redirect(dest);
}

export default async function Connexion({ searchParams }: { searchParams: Promise<{ erreur?: string; suite?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-pharma-800 to-pharma-600 p-4">
      <form action={login} className="card w-full max-w-sm p-6">
        <div className="mb-4 flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="PharmaTrade" width={188} height={44} className="h-12 w-auto" />
        </div>
        <input type="hidden" name="suite" value={sp.suite ?? "/"} />
        <label className="label flex items-center gap-1"><Lock className="h-3.5 w-3.5" />Mot de passe</label>
        <input className="input" type="password" name="password" autoFocus required />
        {sp.erreur && <p className="mt-2 text-sm text-red-600">Mot de passe incorrect.</p>}
        <p className="mt-2 text-xs text-gray-500">Le mot de passe donne l&apos;accès du titulaire, de l&apos;adjoint ou du préparateur.</p>
        <button className="btn-primary mt-4 w-full">Se connecter</button>
      </form>
    </div>
  );
}
