/**
 * Copies text to the system clipboard, falling back to a temporary textarea +
 * `document.execCommand("copy")` when `navigator.clipboard.writeText` is
 * unavailable (e.g. insecure HTTP contexts or restricted mobile browsers).
 */
export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "-9999px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Downloads a Canvas as a PNG using `toBlob` + `URL.createObjectURL` (avoids
 * data-URI length/memory limits on mobile Safari), falling back to `toDataURL`.
 */
export function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string): void {
  const triggerDownload = (href: string, revokeAfter?: () => void) => {
    const link = document.createElement("a");
    link.download = filename;
    link.href = href;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (revokeAfter) {
      window.setTimeout(revokeAfter, 1500);
    }
  };

  if (typeof canvas.toBlob === "function") {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            triggerDownload(url, () => URL.revokeObjectURL(url));
          } else {
            triggerDownload(canvas.toDataURL("image/png"));
          }
        },
        "image/png",
      );
      return;
    } catch {
      // Fall through to toDataURL
    }
  }
  triggerDownload(canvas.toDataURL("image/png"));
}
