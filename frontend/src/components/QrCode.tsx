"use client";
import { useEffect, useState } from "react";

export default function QrCode({ value, size = 150 }: { value: string; size?: number }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let on = true;
    import("qrcode").then((Q) => Q.default.toDataURL(value, { margin: 1, width: size * 2 })).then((u) => on && setSrc(u)).catch(() => {});
    return () => { on = false; };
  }, [value, size]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="Ticket QR code" width={size} height={size} className="rounded-lg bg-white p-1" /> : <div style={{ width: size, height: size }} className="animate-pulse rounded-lg bg-ink/10" />;
}
