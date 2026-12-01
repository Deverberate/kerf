import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

import init from "@/core/wasm/rigfit_wasm";

/**
 * Test bootstrap.
 *
 * The suite runs against the real WebAssembly core, not a stub: the verdicts,
 * the numbers and the sentences under "Why" in these tests come out of Rust.
 *
 * `init()` caches the instantiated module, so doing it here with bytes read off
 * disk means the façade's own `init()` is a no-op — no `fetch` of a `file://`
 * URL, which jsdom cannot do.
 */
// Vite rewrites `new URL(…, import.meta.url)` into an asset URL, which is not a
// file path here; vitest runs from the project root, so resolve from there.
const wasmPath = resolve(process.cwd(), "src/core/wasm/rigfit_wasm_bg.wasm");
await init({ module_or_path: readFileSync(wasmPath) });

// jsdom implements neither of these, and Base UI's primitives probe for them.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
}

const jsdomWindow = window as unknown as { matchMedia?: typeof window.matchMedia };
if (!jsdomWindow.matchMedia) {
  jsdomWindow.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

afterEach(cleanup);
