import { Inter } from "next/font/google";
import { ThemeProvider } from "@/context/theme-context";
import CssBaseline from "@mui/material/CssBaseline";
import NavBar from "@/components/navbar";
import Footer from "@/components/footer";
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from "@vercel/speed-insights/next"
import TrafficBeacon from "@/components/traffic-beacon";
import { playfair } from "@/lib/playfair";
import { DuotoneFilters } from "@/lib/duotone";
import styles from "./layout.module.css";
import { siteOrigin } from "@/lib/site";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  metadataBase: new URL(siteOrigin),
  title: "Morgan Collado",
  description:
    "A skilled software engineer who wants to make the world a better place.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={playfair.variable}>
      <ThemeProvider>
        <CssBaseline />
        <body className={inter.className}>
          <a href="#main-content" className={styles.skipLink}>
            Skip to content
          </a>
          <DuotoneFilters />
          <NavBar />
          <main id="main-content">{children}</main>
          <Footer />
          <Analytics />
          <SpeedInsights />
          <TrafficBeacon />
        </body>
      </ThemeProvider>
    </html>
  );
}
