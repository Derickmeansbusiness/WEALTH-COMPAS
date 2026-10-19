/**
 * Administrative configuration for Wealth Compass.
 *
 * Everything here is public branding/feature configuration only. There is no
 * administrator access to attendee financial records anywhere in the app:
 * records live on each user's device (and, if they opt in, in their own
 * Supabase row-level-secured rows).
 */
export const appConfig = {
  app: {
    name: 'Wealth Compass',
    tagline: 'Track Today. Build Tomorrow.',
    edition: 'STWM Conference 2026 — Building Wealth',
    version: '1.0.0',
    /** Public deployment URL. Leave empty until a deployment has actually been verified. */
    publicUrl: (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined) ?? '',
  },
  conference: {
    enabled: true,
    name: "Some Time With Me Conference '26",
    shortName: 'STWM Conference 2026',
    theme: 'Building Wealth',
    city: 'Abu Dhabi',
    country: 'United Arab Emirates',
    date: '2026-10-25',
    /** Presenter attribution placeholder — replace before the event. */
    presenter: {
      name: 'Conference Presenter',
      title: 'Speaker, STWM Conference 2026',
      note: 'This tool is offered as a complimentary gift to attendees. It is not an official product of the conference organisers unless stated otherwise by the application owner.',
    },
    links: [] as { label: string; url: string }[],
  },
  features: {
    cloudSync: true, // becomes active only when Supabase env vars are configured
    demoMode: true,
    challenge: true,
    academy: true,
    assistant: true,
    pushNotifications: false, // no push infrastructure configured; in-app reminders only
    receiptOcr: false, // future: manual entry is always available
    liveMarketPrices: false, // future: manual valuations only
  },
  localization: {
    defaultLocale: 'en' as const,
    supportedLocales: ['en', 'fr'] as const,
    defaultCurrency: 'AED',
    featuredCurrencies: ['AED', 'USD', 'EUR', 'GBP', 'XAF', 'NGN', 'GHS'],
  },
  legal: {
    disclaimer:
      'Wealth Compass provides educational tools and calculations based only on the records you enter. It does not provide regulated financial, investment, tax or legal advice. Projections are hypothetical and returns are never guaranteed.',
  },
} as const;

export type AppConfig = typeof appConfig;
