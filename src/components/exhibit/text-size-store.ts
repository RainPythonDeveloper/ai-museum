"use client";
import { useSyncExternalStore } from "react";
import { DEFAULT_TEXT_SIZE, parseTextSize, TEXT_SIZE_STORAGE_KEY, type TextSize } from "@/lib/exhibits/reading";

/**
 * Reading text size shared by the "Aa" control and the CSS. The size lives on
 * <html data-reading-size> so every reading surface (original text, future transcripts) can
 * scale with one CSS rule, and it persists in localStorage across exhibits.
 */
const listeners = new Set<() => void>();

function read(): TextSize {
  try {
    return parseTextSize(window.localStorage.getItem(TEXT_SIZE_STORAGE_KEY));
  } catch {
    return DEFAULT_TEXT_SIZE;
  }
}

export function applyTextSize(size: TextSize) {
  document.documentElement.dataset.readingSize = size;
}

export function setTextSize(size: TextSize) {
  try {
    window.localStorage.setItem(TEXT_SIZE_STORAGE_KEY, size);
  } catch {
    // Private mode: the size still applies for this page.
  }
  applyTextSize(size);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === TEXT_SIZE_STORAGE_KEY) {
      applyTextSize(read());
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useTextSize(): TextSize {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_TEXT_SIZE);
}
