"use client";
import { useEffect, useRef, useState } from "react";

declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: object) => string; reset: () => void } } }
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
export const resetCaptcha = () => window.turnstile?.reset();

export default function TurnstileBox({ onToken }: { onToken: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!SITE_KEY) return;
    const handleToken = (value: string) => {
      setReady(Boolean(value));
      onToken(value);
    };
    const draw = () => {
      if (ref.current && window.turnstile && !ref.current.hasChildNodes())
        window.turnstile.render(ref.current, { sitekey: SITE_KEY, callback: handleToken, "expired-callback": () => handleToken(""), "error-callback": () => handleToken("") });
    };
    if (window.turnstile) return draw();
    let s = document.getElementById("cf-turnstile") as HTMLScriptElement | null;
    if (!s) {
      s = document.createElement("script");
      s.id = "cf-turnstile"; s.async = true;
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      document.head.appendChild(s);
    }
    s.addEventListener("load", draw);
    return () => s?.removeEventListener("load", draw);
  }, [onToken]);
  if (!SITE_KEY) return <p className="rounded-lg bg-marigold/30 p-2 text-sm">Human verification is not configured. Add NEXT_PUBLIC_TURNSTILE_SITE_KEY to .env.local.</p>;
  return <div ref={ref} data-turnstile-ready={ready ? "true" : "false"} />;
}
