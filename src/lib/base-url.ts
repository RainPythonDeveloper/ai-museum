import "server-only";
import { headers } from "next/headers";

/** URL that QR codes point to: PUBLIC_BASE_URL if set, else the host the curator is using. */
export async function publicBaseUrl(): Promise<string> {
  const env = process.env.PUBLIC_BASE_URL?.trim();
  if (env) return env.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export const exhibitUrl = (base: string, id: string) => `${base}/e/${id}`;
