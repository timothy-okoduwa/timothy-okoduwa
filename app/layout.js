/** @format */

import { Nunito } from "next/font/google";
import "./globals.css";
import PageBreaker from "./component/PageBreaker";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const viewport = {
  themeColor: "#101010",
};

export const metadata = {
  title: {
    default: "Timothy Okoduwa — Software engineer",
    template: "%s • Timothy Okoduwa",
  },
  description:
    "Software engineer. Creator of InkClash, Freedom, Cloak, Canvoo, and VaultEnv.",
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='20' fill='%23a855f7'/></svg>",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={nunito.variable}>
      <body>
        {children}
        <PageBreaker />
      </body>
    </html>
  );
}
