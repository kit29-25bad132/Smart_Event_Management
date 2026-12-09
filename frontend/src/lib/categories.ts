import type { EventItem } from "@/lib/mocks";

type Cat = { icon: string; from: string; to: string; words: RegExp };
export const CATEGORIES: Record<string, Cat> = {
  Hackathons: { icon: "💻", from: "#5B3DF5", to: "#C2418F", words: /hackathon|coding contest/i },
  Workshops: { icon: "🛠️", from: "#0F766E", to: "#5B3DF5", words: /workshop|bootcamp|hands-on|training/i },
  Business: { icon: "💼", from: "#1B1840", to: "#B45309", words: /business|startup|entrepreneur|finance|marketing/i },
  Seminars: { icon: "🎓", from: "#2563EB", to: "#5B3DF5", words: /seminar|webinar|lecture|talk/i },
  Conferences: { icon: "🎤", from: "#7C3AED", to: "#DB2777", words: /conference|summit|symposium/i },
  Cultural: { icon: "🎭", from: "#C2418F", to: "#FFB000", words: /cultural|music|dance|festival|drama/i },
  Sports: { icon: "🏏", from: "#15803D", to: "#0F766E", words: /sport|cricket|football|marathon|tournament/i },
  Technology: { icon: "⚙️", from: "#4338CA", to: "#0EA5E9", words: /\bai\b|tech|cloud|software|data|design|cyber|robot/i },
};
export const OTHER: Cat = { icon: "📌", from: "#475569", to: "#5B3DF5", words: /$^/ };

// The backend has no category field, so the category is guessed from the title and description.
export const categoryOf = (e: EventItem): string =>
  Object.entries(CATEGORIES).find(([, c]) => c.words.test(`${e.title} ${e.description}`))?.[0] ?? "Other";
export const styleOf = (name: string): Cat => CATEGORIES[name] ?? OTHER;
