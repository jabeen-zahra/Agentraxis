import type { Metadata, Viewport } from 'next';
import '@/app/globals.css';
import { ThemeProvider } from '@/components/providers/theme-provider';

/* No web fonts.
   The interface renders in whatever face the reader's OS already uses. San
   Francisco, Segoe UI, Roboto. Nothing to download, nothing that announces
   itself, and it matches every other application on the machine. The stack is
   declared once, in globals.css. */

const SITE_TAGLINE = 'Agent Security Range';
const SITE_DESCRIPTION =
  'Build an agent topology, attach your agent, run adversarial techniques against it, and see control by control exactly what your enforcement boundary stops.';

export const metadata: Metadata = {
  metadataBase: new URL('https://agentraxis.local'),
  applicationName: 'AgentRaxis',
  title: {
    default: `AgentRaxis · ${SITE_TAGLINE}`,
    template: '%s · AgentRaxis',
  },
  description: SITE_DESCRIPTION,
  keywords: [
    'AI agent security',
    'agent security range',
    'prompt injection testing',
    'tool authorization boundary',
    'MITRE ATLAS',
    'OWASP LLM Top 10',
    'policy enforcement point',
    'agent red teaming',
  ],
  authors: [{ name: 'AgentRaxis' }],
  openGraph: {
    siteName: 'AgentRaxis',
    title: `AgentRaxis · ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `AgentRaxis · ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
  },
  manifest: '/site.webmanifest',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon.svg',
    apple: '/apple-icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0D0D10' },
    { media: '(prefers-color-scheme: light)', color: '#FAFAF9' },
  ],
  colorScheme: 'dark light',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <body
        className="min-h-full flex flex-col bg-surface-primary text-text-primary font-sans"
        suppressHydrationWarning
      >
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
