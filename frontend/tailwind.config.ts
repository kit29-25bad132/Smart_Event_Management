import type { Config } from "tailwindcss";
export default { content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"], theme: { extend: { colors: { ink: "#1B1840", mist: "#F6F7FC", brand: "#5B3DF5", marigold: "#FFB000", "teal-brand": "#0F9D8A", coral: "#E5484D" } } }, plugins: [] } satisfies Config;
