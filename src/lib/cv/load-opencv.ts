/**
 * Lazy, single-flight loader for OpenCV.js in the browser. The 13 MB script is served by
 * /api/scan/opencv and only requested when the wizard first needs it.
 */
import type { OpenCV } from "@/lib/cv/opencv-ops";

export const OPENCV_SCRIPT_URL = "/api/scan/opencv";
const TIMEOUT_MS = 90_000;

let loading: Promise<OpenCV> | null = null;

const isReady = (value: unknown): value is OpenCV => typeof value === "object" && value !== null && "Mat" in value;

export function loadOpenCV(src = OPENCV_SCRIPT_URL): Promise<OpenCV> {
  if (typeof window === "undefined") return Promise.reject(new Error("OpenCV.js runs only in the browser"));
  loading ??= new Promise<OpenCV>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("OpenCV.js не загрузился за 90 секунд — проверьте сеть")), TIMEOUT_MS);
    const done = (cv: OpenCV) => {
      window.clearTimeout(timer);
      resolve(cv);
    };
    const fail = (message: string) => {
      window.clearTimeout(timer);
      reject(new Error(message));
    };
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onerror = () => fail("Не удалось загрузить OpenCV.js (сеть или сервер)");
    script.onload = async () => {
      try {
        // The UMD build sets window.cv to a Promise of the initialized WASM module.
        const value = await (window as unknown as { cv?: unknown }).cv;
        if (isReady(value)) done(value);
        else fail("OpenCV.js загрузился, но не инициализировался");
      } catch (error) {
        fail(`OpenCV.js не инициализировался: ${error instanceof Error ? error.message : String(error)}`);
      }
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    loading = null; // allow a retry
    throw error;
  });
  return loading;
}
