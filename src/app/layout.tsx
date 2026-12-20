import type { Metadata } from "next";
import "./globals.css";
import { currentPharmacy, currentRole } from "@/lib/session";
import TopNav from "@/components/TopNav";

export const metadata: Metadata = {
  title: "Pharma Trade – Trade marketing & merchandising officinal",
  description: "Pilotage commercial officinal : plan d'occupation au sol, opérations TG et bacs, plan commercial et catalogue.",
  icons: { icon: "/icon.png" },
};
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { current, list } = await currentPharmacy();
  const role = await currentRole();
  return (
    <html lang="fr">
      <body className="min-h-screen antialiased">
        <TopNav pharmacies={list.map((p) => ({ id: p.id, name: p.name }))} currentId={current.id} canLogout={!!process.env.APP_PASSWORD} hide={role === "titulaire" ? [] : role === "adjoint" ? ["/labos"] : ["/", "/labos", "/gammes"]} />
        <main className="mx-auto max-w-[1600px] px-4 py-4">{children}</main>
      </body>
    </html>
  );
}
