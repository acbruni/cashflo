import { useEffect, useRef, useState } from "react";
import { parseSetupLink, type SyncConfig } from "./github";
import { Sheet } from "./ui";

export function QrScanner({ onFound, onClose }: { onFound: (c: SyncConfig) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onFound);
  found.current = onFound;
  const [error, setError] = useState("");
  const [wrong, setWrong] = useState(false);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("camera");
        const [{ default: jsQR }, s] = await Promise.all([
          import("jsqr"),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }),
        ]);
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const v = video.current;
        if (!v || !ctx) return;
        v.srcObject = s;
        await v.play();
        const tick = () => {
          if (stopped) return;
          if (v.readyState >= 2 && v.videoWidth) {
            const w = 640;
            const h = Math.round((v.videoHeight * w) / v.videoWidth);
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(v, 0, 0, w, h);
            const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
            if (code?.data) {
              const c = parseSetupLink(code.data);
              if (c) {
                stopped = true;
                s.getTracks().forEach((t) => t.stop());
                found.current(c);
                return;
              }
              setWrong(true);
            }
          }
          timer = window.setTimeout(tick, 120);
        };
        tick();
      } catch (e) {
        setError(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Wallet non ha il permesso di usare la fotocamera. Consentilo dalle impostazioni del telefono oppure incolla il link di collegamento."
            : "Non riesco ad aprire la fotocamera. Incolla il link di collegamento al posto del codice QR.",
        );
      }
    })();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <Sheet title="Inquadra il codice QR" onClose={onClose}>
      {error ? (
        <p role="alert" className="py-6 text-center text-[15px] text-[var(--expense)]">{error}</p>
      ) : (
        <>
          <div className="relative mx-auto mt-1 aspect-square w-full max-w-sm overflow-hidden rounded-3xl bg-black">
            <video ref={video} playsInline muted className="h-full w-full object-cover" />
            <div aria-hidden className="pointer-events-none absolute inset-[14%] rounded-3xl border-[3px] border-white/85" />
          </div>
          <p className="mt-3 text-center text-[15px] leading-snug text-[var(--dim)]">
            {wrong ? "Questo codice QR non è un collegamento di Wallet." : "Inquadra il codice mostrato da un dispositivo già collegato."}
          </p>
        </>
      )}
    </Sheet>
  );
}
