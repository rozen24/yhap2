import type { Metadata } from 'next';
import Script from 'next/script';
import type { ReactNode } from 'react';
import '@fontsource/hind-siliguri/bengali-400.css';
import '@fontsource/hind-siliguri/bengali-600.css';
import '@fontsource/hind-siliguri/bengali-700.css';
import '@fontsource/hind-siliguri/latin-400.css';
import '@fontsource/hind-siliguri/latin-600.css';
import '@fontsource/hind-siliguri/latin-700.css';
import '@/styles/site.css';
import { Providers } from '@/components/Providers';
import { THEME_BOOT_SCRIPT } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'যুব স্বাস্থ্য দূত কর্মসূচি · Young Health Ambassador Programme',
  description: 'Learn, earn your certificate and become a Young Health Ambassador. A joint initiative of MoHFW and UNICEF Bangladesh.',
};

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" data-lang="bn" suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Script id="theme-boot" strategy="beforeInteractive">{THEME_BOOT_SCRIPT}</Script>
      </head>
      <body className="y-app">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
