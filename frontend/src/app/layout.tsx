import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import ChatWidget from "@/components/ChatWidget";
import ToastHost from "@/components/ToastHost";
import { LangProvider } from "@/lib/i18n";

export const metadata = { title: "SmartEvent", description: "Discover and manage events with an AI assistant." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LangProvider>
          <Nav />
          <main className="mx-auto min-h-[70vh] max-w-5xl p-4">{children}</main>
          <Footer />
          <ChatWidget />
          <ToastHost />
        </LangProvider>
      </body>
    </html>
  );
}
