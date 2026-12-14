# Familie

A minimal Vite and React foundation for Familie.

## Getting started

Use Node.js 22.12 or later, then install dependencies and start the development server:

```sh
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` using your Supabase project's URL and publishable/anon key. Restart the dev server after changing these values. Only use a public client key here, never a service-role key: Vite exposes `VITE_` variables in the browser bundle.

The starter screen reports whether the client initialized; it does not test network connectivity or verify credentials. When configuration is missing or invalid, the app still renders a warning.

Run `npm run build` to generate the production site in `dist`, and `npm run preview` to preview it locally. On Vercel, configure the same environment variables and use the standard Vite build settings.
