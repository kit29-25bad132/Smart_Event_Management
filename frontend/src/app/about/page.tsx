const security = ["Human check on sign in and sign up", "Password strength meter", "Pause after 3 wrong login attempts", "Automatic log out after 15 minutes of no activity", "Protected pages redirect to log in", "Browser security headers"];

export default function About() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">About us</h1>
      <section className="card">
        <h2 className="text-xl font-bold">Our mission</h2>
        <p className="mt-1">SmartEvent makes it easy to find events, register and manage your tickets, with an AI assistant that can do it for you in plain language.</p>
      </section>
      <section className="card">
        <h2 className="text-xl font-bold">How it works</h2>
        <p className="mt-1">You can browse events yourself or chat with the assistant. It searches events, checks seats and registers you through the same secure system the website uses.</p>
      </section>
      <section className="card">
        <h2 className="text-xl font-bold">Built by our team</h2>
        <p className="mt-1">SmartEvent is an Infosys internship project built by a student team.</p>
      </section>
      <section className="card">
        <h2 className="text-xl font-bold">Security</h2>
        <ul className="mt-1 list-disc pl-5">{security.map((s) => <li key={s}>{s}</li>)}</ul>
      </section>
    </div>
  );
}
