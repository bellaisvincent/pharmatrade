import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { currentPharmacy } from "@/lib/session";

// Changement de pharmacie depuis l'en-tête des écrans
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const suite = req.nextUrl.searchParams.get("suite") || "/";
  const { list } = await currentPharmacy();
  const url = new URL(suite.startsWith("/") && !suite.startsWith("//") ? suite : "/", req.url);
  const res = NextResponse.redirect(url);
  if (list.some((p) => String(p.id) === id)) res.cookies.set("pt_pharmacy", String(id), { path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
