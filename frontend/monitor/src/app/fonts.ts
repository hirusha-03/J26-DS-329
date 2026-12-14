import { Fira_Code, Fira_Sans, Noto_Sans_Sinhala } from "next/font/google";

// Design-system fonts (plan §3.3). next/font self-hosts them, so they work offline.
// Exposed as CSS variables; @vanilla/ui/tokens.css builds font-ui / font-num from them.
const firaSans = Fira_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-fira-sans", display: "swap" });
const firaCode = Fira_Code({ subsets: ["latin"], weight: ["500"], variable: "--font-fira-code", display: "swap" });
const notoSinhala = Noto_Sans_Sinhala({ subsets: ["sinhala"], weight: ["400", "600"], variable: "--font-noto-sinhala", display: "swap" });

export const fontVariables = `${firaSans.variable} ${firaCode.variable} ${notoSinhala.variable}`;
