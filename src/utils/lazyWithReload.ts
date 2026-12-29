import React, { lazy } from "react";

const CHUNK_RELOAD_KEY = "dictation-studio:chunk-reload";

// A deployment replaces Vite's hashed chunks. If an already-open tab still has the old
// index.html, a route opened later can request a chunk that no longer exists and React.lazy
// otherwise leaves the whole route blank. Refresh once with a cache-busting query so the tab
// receives the current manifest. A second failure is allowed to surface to the app boundary.
export function lazyWithReload<T extends React.ComponentType<unknown>>(
  load: () => Promise<{ default: T }>,
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const module = await load();
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      return module;
    } catch (error) {
      if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, "1");
        const url = new URL(window.location.href);
        url.searchParams.set("_chunk_reload", Date.now().toString());
        window.location.replace(url.toString());
        return new Promise<never>(() => undefined);
      }
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      throw error;
    }
  });
}
