import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { Plus, Lock } from "lucide-react";
import { AUTH_COOKIE, authToken } from "@/lib/auth-token";

async function login(fd: FormData) {
  "use server";
  const pwd = process.env.APP_PASSWORD;
  const suite = String(fd.get("suite") || "/");
  const dest = suite.startsWith("/") && !suite.startsWith("//") ? suite : "/";
  if (!pwd) redirect(dest);
  if (String(fd.get("password") ?? "") !== pwd) redirect(`/connexion?erreur=1&suite=${encodeURIComponent(dest)}`);
  (await cookies()).set(AUTH_COOKIE, await authToken(pwd!), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  redirect(dest);
}

export default async function Connexion({ searchParams }: { searchParams: Promise<{ erreur?: string; suite?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-pharma-800 to-pharma-600 p-4">
      <form action={login} className="card w-full max-w-sm p-6">
        <div className="mb-4 flex items-center gap-2 text-pharma-800">
          <Plus className="h-8 w-8 rounded-md bg-pharma-500 p-1 text-white" strokeWidth={4} />
          <span className="text-2xl font-bold">Pharma Trade</span>
        </div>
        <input type="hidden" name="suite" value={sp.suite ?? "/"} />
        <label className="label flex items-center gap-1"><Lock className="h-3.5 w-3.5" />Mot de passe</label>
        <input className="input" type="password" name="password" autoFocus required />
        {sp.erreur && <p className="mt-2 text-sm text-red-600">Mot de passe incorrect.</p>}
        <button className="btn-primary mt-4 w-full">Se connecter</button>
      </form>
    </div>
  );
}
