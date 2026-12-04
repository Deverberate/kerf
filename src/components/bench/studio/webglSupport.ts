/**
 * Pre-flight WebGL capability detection (M5.1 Rendering Foundation).
 *
 * Intentionally avoids importing `three` or `@react-three/fiber` so capability
 * gating happens before triggering the lazy 3D bundle chunk.
 */

export interface WebGLCapability {
  supported: boolean;
  contextVersion: "webgl2" | "webgl" | null;
  reason: string | null;
}

const CONTEXT_OPTIONS: WebGLContextAttributes = {
  alpha: false,
  antialias: true,
  powerPreference: "high-performance",
  failIfMajorPerformanceCaveat: false,
};

function releaseProbeContext(gl: unknown): void {
  if (!gl || typeof gl !== "object") {
    return;
  }
  const maybeGl = gl as {
    getExtension?: (name: string) => { loseContext?: () => void } | null;
  };
  if (typeof maybeGl.getExtension !== "function") {
    return;
  }
  try {
    const loseExt = maybeGl.getExtension("WEBGL_lose_context");
    loseExt?.loseContext?.();
  } catch {
    // Ignore probe cleanup errors on minimal/stubbed WebGL contexts.
  }
}

/**
 * Probes whether the current browser environment can create a WebGL2 or WebGL1
 * context and immediately releases the probe context to avoid leaking slots.
 */
export function detectWebGLSupport(probeCanvas?: HTMLCanvasElement): WebGLCapability {
  if (typeof document === "undefined" && !probeCanvas) {
    return {
      supported: false,
      contextVersion: null,
      reason: "Browser DOM is unavailable in this environment.",
    };
  }

  let canvas: HTMLCanvasElement;
  try {
    canvas = probeCanvas ?? document.createElement("canvas");
  } catch {
    return {
      supported: false,
      contextVersion: null,
      reason: "Unable to create a canvas element for WebGL probing.",
    };
  }

  if (typeof canvas.getContext !== "function") {
    return {
      supported: false,
      contextVersion: null,
      reason: "Canvas 3D context API is unavailable.",
    };
  }

  const attempts: { id: string; version: "webgl2" | "webgl" }[] = [
    { id: "webgl2", version: "webgl2" },
    { id: "webgl", version: "webgl" },
    { id: "experimental-webgl", version: "webgl" },
  ];

  let threw = false;
  for (const attempt of attempts) {
    try {
      const ctx = canvas.getContext(attempt.id, CONTEXT_OPTIONS);
      if (ctx) {
        releaseProbeContext(ctx);
        return {
          supported: true,
          contextVersion: attempt.version,
          reason: null,
        };
      }
    } catch {
      threw = true;
    }
  }

  return {
    supported: false,
    contextVersion: null,
    reason: threw
      ? "WebGL context initialization threw a driver or security error."
      : "No WebGL2 or WebGL context could be created by this browser/GPU.",
  };
}
