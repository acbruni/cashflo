export type Platform = "ios" | "android" | "desktop";

function detect(): Platform {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return "desktop";
}

export const platform: Platform = (() => {
  try {
    const forced = new URLSearchParams(location.search).get("piattaforma");
    if (forced === "ios" || forced === "android" || forced === "desktop") return forced;
  } catch {}
  return detect();
})();

export const isAndroid = platform === "android";

export const standalone =
  (typeof matchMedia !== "undefined" && matchMedia("(display-mode: standalone)").matches) ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function applyPlatform() {
  document.documentElement.dataset.platform = platform;
  document.documentElement.dataset.display = standalone ? "app" : "browser";
  if (platform !== "android") return;
  const colors: Record<string, string> = { light: "#f4f9f4", dark: "#101512" };
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = (m.media ?? "").includes("dark") ? colors.dark! : colors.light!;
  });
}

export function haptic(ms = 8) {
  if (isAndroid && "vibrate" in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {}
  }
}
