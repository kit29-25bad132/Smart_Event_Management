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
  "Fully booked": { hi: "पूरी तरह भरा हुआ", ta: "முழுமையாக நிரம்பியது" },
  "seats left": { hi: "सीटें बची हैं", ta: "இருக்கைகள் உள்ளன" },
  "View and register": { hi: "देखें और पंजीकरण करें", ta: "பார்த்து பதிவு செய்யுங்கள்" },
  "View details": { hi: "विवरण देखें", ta: "விவரங்களைப் பார்க்க" },
  "Search events by name or description": { hi: "नाम या विवरण से कार्यक्रम खोजें", ta: "பெயர் அல்லது விளக்கத்தால் நிகழ்வுகளைத் தேடுங்கள்" },
  "All": { hi: "सभी", ta: "அனைத்தும்" },
  "Upcoming": { hi: "आगामी", ta: "வரவிருக்கும்" },
  "Today": { hi: "आज", ta: "இன்று" },
  "This week": { hi: "इस सप्ताह", ta: "இந்த வாரம்" },
  "This month": { hi: "इस महीने", ta: "இந்த மாதம்" },
  "Past": { hi: "बीते", ta: "கடந்தவை" },
  "When": { hi: "कब", ta: "எப்போது" },
  "Location": { hi: "स्थान", ta: "இடம்" },
  "Seats open": { hi: "खाली सीटें", ta: "காலி இருக்கைகள்" },
  "Saved": { hi: "सहेजे गए", ta: "சேமித்தவை" },
  "Clear filters": { hi: "फ़िल्टर हटाएँ", ta: "வடிகட்டிகளை நீக்கு" },
  "Show calendar": { hi: "कैलेंडर दिखाएँ", ta: "நாட்காட்டியைக் காட்டு" },
  "Show cards": { hi: "कार्ड दिखाएँ", ta: "அட்டைகளைக் காட்டு" },
  "Featured upcoming event": { hi: "विशेष आगामी कार्यक्रम", ta: "சிறப்பு வரவிருக்கும் நிகழ்வு" },
  "Technology": { hi: "प्रौद्योगिकी", ta: "தொழில்நுட்பம்" },
  "Workshops": { hi: "कार्यशालाएँ", ta: "பயிலரங்குகள்" },
  "Hackathons": { hi: "हैकाथॉन", ta: "ஹேக்கத்தான்" },
  "Conferences": { hi: "सम्मेलन", ta: "மாநாடுகள்" },
  "Cultural": { hi: "सांस्कृतिक", ta: "கலாச்சாரம்" },
  "Seminars": { hi: "संगोष्ठी", ta: "கருத்தரங்குகள்" },
  "Sports": { hi: "खेल", ta: "விளையாட்டு" },
  "Business": { hi: "व्यापार", ta: "வணிகம்" },
  "Welcome back": { hi: "वापसी पर स्वागत है", ta: "மீண்டும் வருக" },
  "Registered events": { hi: "पंजीकृत कार्यक्रम", ta: "பதிவு செய்த நிகழ்வுகள்" },
  "Completed": { hi: "पूर्ण", ta: "முடிந்தவை" },
  "Quick actions": { hi: "त्वरित कार्य", ta: "விரைவு செயல்கள்" },
  "Ask the assistant": { hi: "सहायक से पूछें", ta: "உதவியாளரிடம் கேளுங்கள்" },
  "Edit profile": { hi: "प्रोफ़ाइल संपादित करें", ta: "சுயவிவரத்தைத் திருத்து" },
  "Your events by category": { hi: "श्रेणी के अनुसार आपके कार्यक्रम", ta: "வகை வாரியாக உங்கள் நிகழ்வுகள்" },
  "Recent activity": { hi: "हाल की गतिविधि", ta: "சமீபத்திய செயல்பாடு" },
  "Recommended for you": { hi: "आपके लिए सुझाव", ta: "உங்களுக்கான பரிந்துரைகள்" },
  "Registration history": { hi: "पंजीकरण इतिहास", ta: "பதிவு வரலாறு" },
  "Download": { hi: "डाउनलोड", ta: "பதிவிறக்கு" },
  "Add to calendar": { hi: "कैलेंडर में जोड़ें", ta: "நாட்காட்டியில் சேர்" },
  "Confirmed": { hi: "पुष्टि हो गई", ta: "உறுதிசெய்யப்பட்டது" },
  "Checked in": { hi: "उपस्थिति दर्ज", ta: "வருகை பதிவானது" },
  "Ticket ID": { hi: "टिकट आईडी", ta: "டிக்கெட் ஐடி" },
  "Participant": { hi: "प्रतिभागी", ta: "பங்கேற்பாளர்" },
  "Cancel registration": { hi: "पंजीकरण रद्द करें", ta: "பதிவை ரத்து செய்" },
  "Email": { hi: "ईमेल", ta: "மின்னஞ்சல்" },
  "Password": { hi: "पासवर्ड", ta: "கடவுச்சொல்" },
  "Confirm password": { hi: "पासवर्ड की पुष्टि करें", ta: "கடவுச்சொல்லை உறுதிப்படுத்துக" },
  "Remember me": { hi: "मुझे याद रखें", ta: "என்னை நினைவில் கொள்" },
  "Show": { hi: "दिखाएँ", ta: "காட்டு" },
  "Hide": { hi: "छिपाएँ", ta: "மறை" },
  "New here? Create an account": { hi: "नए हैं? खाता बनाएँ", ta: "புதியவரா? கணக்கை உருவாக்குங்கள்" },
  "Already have an account? Log in": { hi: "पहले से खाता है? लॉग इन करें", ta: "ஏற்கனவே கணக்கு உள்ளதா? உள்நுழையுங்கள்" },
  "Please wait…": { hi: "कृपया प्रतीक्षा करें…", ta: "காத்திருக்கவும்…" },
  "Join SmartEvent": { hi: "SmartEvent से जुड़ें", ta: "SmartEvent-இல் சேருங்கள்" },
  "Event assistant": { hi: "कार्यक्रम सहायक", ta: "நிகழ்வு உதவியாளர்" },
  "New chat": { hi: "नई चैट", ta: "புதிய உரையாடல்" },
  "Chat history": { hi: "चैट इतिहास", ta: "உரையாடல் வரலாறு" },
  "Clear conversation": { hi: "बातचीत साफ़ करें", ta: "உரையாடலை அழி" },
  "How can I help you today?": { hi: "आज मैं आपकी कैसे मदद कर सकता हूँ?", ta: "இன்று நான் உங்களுக்கு எப்படி உதவலாம்?" },
  "Send": { hi: "भेजें", ta: "அனுப்பு" },
  "Ask about events, venues or registration…": { hi: "कार्यक्रम, स्थान या पंजीकरण के बारे में पूछें…", ta: "நிகழ்வுகள், இடங்கள் அல்லது பதிவு பற்றி கேளுங்கள்…" },
  "Find AI workshops this weekend": { hi: "इस सप्ताहांत एआई कार्यशालाएँ खोजें", ta: "இந்த வார இறுதியில் AI பயிலரங்குகளைத் தேடு" },
  "Which events still have seats left?": { hi: "किन कार्यक्रमों में अभी सीटें बची हैं?", ta: "எந்த நிகழ்வுகளில் இன்னும் இருக்கைகள் உள்ளன?" },
  "Register me for the AI agents workshop": { hi: "मुझे एआई एजेंट कार्यशाला में पंजीकृत करें", ta: "AI ஏஜென்ட் பயிலரங்கில் என்னைப் பதிவு செய்" },
  "Where is the cloud bootcamp held?": { hi: "क्लाउड बूटकैंप कहाँ होगा?", ta: "கிளவுட் பூட்கேம்ப் எங்கு நடக்கிறது?" },
  "What is the cancellation policy?": { hi: "रद्दीकरण नीति क्या है?", ta: "ரத்து கொள்கை என்ன?" },
  "What events are on this month?": { hi: "इस महीने कौन से कार्यक्रम हैं?", ta: "இந்த மாதம் என்ன நிகழ்வுகள் உள்ளன?" },
  "Notifications": { hi: "सूचनाएँ", ta: "அறிவிப்புகள்" },
  "Mark all read": { hi: "सभी पढ़ा हुआ चिह्नित करें", ta: "அனைத்தையும் படித்ததாகக் குறி" },
  "Clear history": { hi: "इतिहास साफ़ करें", ta: "வரலாற்றை அழி" },
  "Unread": { hi: "अपठित", ta: "படிக்காதவை" },
  "Home": { hi: "होम", ta: "முகப்பு" },
  "About": { hi: "परिचय", ta: "எங்களைப் பற்றி" },
  "Sign In": { hi: "साइन इन", ta: "உள்நுழை" },
  "AI Assistant": { hi: "एआई सहायक", ta: "AI உதவியாளர்" },
  "My Registrations": { hi: "मेरे पंजीकरण", ta: "என் பதிவுகள்" },
  "Explore All Events": { hi: "सभी कार्यक्रम देखें", ta: "அனைத்து நிகழ்வுகளையும் காண்க" },
  "Find upcoming events": { hi: "आगामी कार्यक्रम खोजें", ta: "வரவிருக்கும் நிகழ்வுகளைத் தேடு" },
  "Recommend events": { hi: "कार्यक्रम सुझाएँ", ta: "நிகழ்வுகளைப் பரிந்துரை" },
  "Find venues near me": { hi: "मेरे पास के स्थान खोजें", ta: "எனக்கு அருகிலுள்ள இடங்களைத் தேடு" },
  "How to register for an event?": { hi: "किसी कार्यक्रम के लिए पंजीकरण कैसे करें?", ta: "ஒரு நிகழ்வுக்கு எப்படிப் பதிவு செய்வது?" },
  "What are the ticket prices?": { hi: "टिकट की कीमतें क्या हैं?", ta: "டிக்கெட் விலைகள் என்ன?" },
  "How can I cancel a booking?": { hi: "बुकिंग कैसे रद्द करें?", ta: "முன்பதிவை எப்படி ரத்து செய்வது?" },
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
