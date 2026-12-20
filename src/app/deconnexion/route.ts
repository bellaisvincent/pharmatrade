import { NextResponse } from "next/server";
import { AUTH_COOKIE } from "@/lib/auth-token";

export async function GET(req: Request) {
  const res = NextResponse.redirect(new URL("/connexion", req.url));
  res.cookies.delete(AUTH_COOKIE);
  return res;
}
