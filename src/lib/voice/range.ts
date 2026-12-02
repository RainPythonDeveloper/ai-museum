/**
 * HTTP Range support for audio. iOS Safari plays an <audio> source only when the server
 * answers its "bytes=0-1" probe with 206 Partial Content.
 */

/** Parses a single "bytes=start-end" range; null for none or an unsatisfiable/multi range. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null {
  if (!header || size <= 0) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start: number;
  let end: number;
  if (m[1] === "") {
    // suffix range: last N bytes
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start > end || start >= size) return null;
  return { start, end };
}

/** MP3 response for the whole file or the requested range. */
export function audioResponse(bytes: Uint8Array, rangeHeader: string | null, extraHeaders: Record<string, string> = {}): Response {
  const base = { "Content-Type": "audio/mpeg", "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=600", ...extraHeaders };
  const range = parseRange(rangeHeader, bytes.length);
  if (!range) {
    return new Response(new Uint8Array(bytes), { headers: { ...base, "Content-Length": String(bytes.length) } });
  }
  const part = bytes.subarray(range.start, range.end + 1);
  return new Response(new Uint8Array(part), {
    status: 206,
    headers: { ...base, "Content-Length": String(part.length), "Content-Range": `bytes ${range.start}-${range.end}/${bytes.length}` },
  });
}
