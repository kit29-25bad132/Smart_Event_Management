import "./globals.css";
import Nav from "@/components/Nav";
import ChatWidget from "@/components/ChatWidget";
import { LangProvider } from "@/lib/i18n";

export const metadata = { title: "SmartEvent" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;700&display=swap" />
      </head>
      <body>
        <LangProvider>
          <Nav />
          <main className="mx-auto max-w-4xl p-4">{children}</main>
          <ChatWidget />
        </LangProvider>
      </body>
    </html>
  );
}
