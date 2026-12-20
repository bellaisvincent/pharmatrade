// Jeton de session dérivé du mot de passe (HMAC-SHA256), compatible Proxy (Web Crypto).
export const AUTH_COOKIE = "pt_auth";

export async function authToken(password: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("pharmatrade-session-v1"));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
