"use client";
// The hand pointer drags whatever registered here (the home cover flow) instead of scrolling the page
// when a pinch starts inside an element marked with DRAG_ATTR.
import type { GalleryHandle } from "@/components/kiosk/Gallery";

export const DRAG_ATTR = "data-gesture-drag";

let dragger: GalleryHandle | null = null;

export function registerDragger(handle: GalleryHandle): () => void {
  dragger = handle;
  return () => {
    if (dragger === handle) dragger = null;
  };
}

export const activeDragger = () => dragger;
