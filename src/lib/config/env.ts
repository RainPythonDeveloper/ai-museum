/**
 * Typed access to environment variables.
 * Every missing or invalid variable produces an error that names the variable,
 * so the jury can fix the setup from the message alone.
 */

export type Env = Record<string, string | undefined>;

export class EnvError extends Error {
  constructor(
    readonly variable: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class MissingEnvError extends EnvError {
  constructor(variable: string, purpose?: string) {
    const why = purpose ? ` (needed for ${purpose})` : "";
    super(variable, `Missing environment variable ${variable}${why}. Copy .env.example to .env and set it.`);
  }
}

export class InvalidEnvError extends EnvError {}

/** Returns the trimmed value, or undefined when the variable is unset or blank. */
export function optionalEnv(name: string, env: Env = process.env): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

export function requireEnv(name: string, purpose?: string, env: Env = process.env): string {
  const value = optionalEnv(name, env);
  if (!value) throw new MissingEnvError(name, purpose);
  return value;
}

export const DEFAULT_PUBLIC_BASE_URL = "http://localhost:3000";

/** Base URL that QR codes point to, without a trailing slash. */
export function getPublicBaseUrl(env: Env = process.env): string {
  const raw = optionalEnv("PUBLIC_BASE_URL", env) ?? DEFAULT_PUBLIC_BASE_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new InvalidEnvError("PUBLIC_BASE_URL", `PUBLIC_BASE_URL is not a valid URL: "${raw}"`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InvalidEnvError("PUBLIC_BASE_URL", `PUBLIC_BASE_URL must start with http:// or https://, got "${raw}"`);
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}
