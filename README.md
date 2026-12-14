# Familie

En norsk familiekalender for samvær, byttedager og notater.

## Kom i gang

Bruk Node.js 22.12 eller nyere:

```sh
npm install
cp .env.example .env.local
npm run dev
```

Sett `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY` til prosjektets URL og offentlige anon/publishable-nøkkel. Kjør `supabase/schema.sql` i Supabase SQL Editor på et nytt prosjekt, og opprett en administrator i Supabase Auth. Sett eventuelt `VITE_FAMILY_PIN` til en firesifret kode (standard `1234`). Start utviklingsserveren på nytt etter endringer i miljøvariablene.

**Viktig om tilgang:** Familie-PIN er kun en lokal bekvemmelighetslås, ikke beskyttelse av data. Vite-variablene er offentlige, og alle med prosjektets offentlige nøkkel kan lese kalenderen og notatene direkte via Supabase. Ikke lagre sensitive opplysninger. SQL-policyene tillater alle autentiserte brukere å redigere: deaktiver offentlig registrering i Supabase Auth og opprett bare betrodde administratorkontoer. Bruk aldri en service-role-nøkkel i klienten.

Administrator kan redigere dager og notater, eller lagre en 42-dagers turnus i Innstillinger. Startdatoen må være en mandag. Generering overskriver dagvalg i valgt periode, også med «Ingen», men beholder eksisterende notater. Byttedager telles separat i månedsoversikten. Kalenderendringer synkroniseres via Supabase Realtime.

Kjør `npm run build` for produksjonsbygg og `npm run preview` for å forhåndsvise det. På Vercel konfigureres de samme miljøvariablene og standard Vite-bygg brukes.
