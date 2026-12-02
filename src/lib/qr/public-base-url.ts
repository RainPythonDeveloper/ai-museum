import "server-only";
import { headers } from "next/headers";
import { getPublicBaseUrl, optionalEnv } from "@/lib/config/env";

/** URL that QR codes point to: PUBLIC_BASE_URL if set, else the host the curator is using right now. */
export async function publicBaseUrl(): Promise<string> {
  if (optionalEnv("PUBLIC_BASE_URL")) return getPublicBaseUrl();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}
