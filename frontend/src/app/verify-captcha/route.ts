export async function POST(req: Request) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const body = await req.json().catch(() => ({}));
  if (!secret || typeof body.token !== "string" || !body.token) return Response.json({ ok: false }, { status: 400 });
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret, response: body.token }),
  });
  const d = await r.json().catch(() => ({}));
  return Response.json({ ok: d.success === true });
}
