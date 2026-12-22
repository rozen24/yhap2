import type { Metadata } from 'next';
import Script from 'next/script';
import type { ReactNode } from 'react';
import '@fontsource/hind-siliguri/bengali-400.css';
import '@fontsource/hind-siliguri/bengali-500.css';
import '@fontsource/hind-siliguri/bengali-600.css';
import '@fontsource/hind-siliguri/bengali-700.css';
import '@fontsource/hind-siliguri/latin-400.css';
import '@fontsource/hind-siliguri/latin-500.css';
import '@fontsource/hind-siliguri/latin-600.css';
import '@fontsource/hind-siliguri/latin-700.css';
import '@fontsource/noto-serif-bengali/bengali-700.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
// The original dashboard.html styles, so every imported lesson looks exactly as before.
import '@/legacy/dashboard.css';
import '@/legacy/lesson-extra.css';
import '@/styles/learn.css';
import { Providers } from '@/components/Providers';
import { THEME_BOOT_SCRIPT } from '@/lib/i18n';

export const metadata: Metadata = { title: 'শেখার ড্যাশবোর্ড · YHAP Learning' };

export default function LearnRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" data-lang="bn" suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Script id="theme-boot" strategy="beforeInteractive">{THEME_BOOT_SCRIPT}</Script>
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
