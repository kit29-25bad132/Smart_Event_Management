"use client";
import { createContext, useContext, useEffect, useState } from "react";

export const LANGS = { en: "English", hi: "हिन्दी", ta: "தமிழ்" };
export type Lang = keyof typeof LANGS;

const dict: Record<string, { hi: string; ta: string }> = {
  "Events": { hi: "कार्यक्रम", ta: "நிகழ்வுகள்" },
  "Dashboard": { hi: "डैशबोर्ड", ta: "டாஷ்போர்டு" },
  "My tickets": { hi: "मेरे टिकट", ta: "என் டிக்கெட்டுகள்" },
  "Assistant": { hi: "सहायक", ta: "உதவியாளர்" },
  "Venues": { hi: "स्थान", ta: "இடங்கள்" },
  "Profile": { hi: "प्रोफ़ाइल", ta: "சுயவிவரம்" },
  "About us": { hi: "हमारे बारे में", ta: "எங்களைப் பற்றி" },
  "Log in": { hi: "लॉग इन", ta: "உள்நுழை" },
  "Explore Events": { hi: "कार्यक्रम खोजें", ta: "நிகழ்வுகளை ஆராயுங்கள்" },
  "Discover AI Features": { hi: "AI सुविधाएँ देखें", ta: "AI அம்சங்களைக் கண்டறியுங்கள்" },
  "Featured event": { hi: "विशेष कार्यक्रम", ta: "சிறப்பு நிகழ்வு" },
  "Key features": { hi: "मुख्य सुविधाएँ", ta: "முக்கிய அம்சங்கள்" },
  "How it works": { hi: "यह कैसे काम करता है", ta: "இது எவ்வாறு செயல்படுகிறது" },
  "Platform statistics": { hi: "प्लेटफ़ॉर्म आँकड़े", ta: "தளப் புள்ளிவிவரங்கள்" },
  "Log out": { hi: "लॉग आउट", ta: "வெளியேறு" },
  "Create account": { hi: "खाता बनाएँ", ta: "கணக்கை உருவாக்கு" },
  "Get started": { hi: "शुरू करें", ta: "தொடங்குங்கள்" },
  "Browse events": { hi: "कार्यक्रम देखें", ta: "நிகழ்வுகளைப் பார்க்க" },
  "Upcoming events": { hi: "आने वाले कार्यक्रम", ta: "வரவிருக்கும் நிகழ்வுகள்" },
  "Prove you are human": { hi: "साबित करें कि आप इंसान हैं", ta: "நீங்கள் மனிதர் என்பதை உறுதிப்படுத்துங்கள்" },
  "Discover and join events with one smart assistant": { hi: "एक स्मार्ट सहायक के साथ कार्यक्रम खोजें और जुड़ें", ta: "ஒரு ஸ்மார்ட் உதவியாளருடன் நிகழ்வுகளைக் கண்டறிந்து சேருங்கள்" },
};

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, set] = useState<Lang>("en");
  useEffect(() => {
    const s = localStorage.getItem("lang") as Lang | null;
    if (s && s in LANGS) { set(s); document.documentElement.lang = s; }
  }, []);
  const setLang = (l: Lang) => { set(l); localStorage.setItem("lang", l); document.documentElement.lang = l; };
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export function useT() {
  const { lang, setLang } = useContext(Ctx);
  const t = (s: string) => (lang === "en" ? s : dict[s]?.[lang] ?? s);
  return { t, lang, setLang };
}
