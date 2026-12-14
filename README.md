# Visitation

En norsk familiekalender for samvær, byttedager og notater.

## Kom i gang

Bruk Node.js 22.12 eller nyere:

```sh
npm install
cp .env.example .env.local
npm run dev
```

Sett `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY` til prosjektets URL og offentlige anon/publishable-nøkkel. Kjør `supabase/schema.sql` i Supabase SQL Editor på et nytt prosjekt, og opprett en administrator i Supabase Auth. Sett eventuelt `VITE_FAMILY_PIN` til en firesifret kode (standard `1234`). Start utviklingsserveren på nytt etter endringer i miljøvariablene.

For eksisterende prosjekter, kjør `supabase/vacation-status-migration.sql` hvis den ikke allerede er kjørt, og deretter `supabase/overlays-migration.sql` én gang i SQL Editor før den nye versjonen tas i bruk.

For både nye og eksisterende prosjekter, kjør også `supabase/backup-migration.sql` én gang for å aktivere cloud backup.

Kjør deretter `supabase/messages-migration.sql` for meldinger, Realtime og administratorbegrensede skrive- og backup-policyer. Opprett begge foreldrekontoene i Supabase Auth, og gi Pappa den **serverstyrte** `app_metadata.role`-verdien `admin` (for eksempel i SQL Editor, med riktig e-postadresse):

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'pappa@example.com';
```

La Mamma være uten administratorrolle, og logg inn på nytt etter endring av metadata for å fornye JWT-tokenet. Klienten kjenner også igjen `user_metadata.role = admin` eller e-posten i `VITE_ADMIN_EMAIL`, men disse gir **ikke** skrivetilgang i databasen: `app_metadata.role` må alltid settes for Pappa. `VITE_ADMIN_EMAIL` er offentlig og må ikke brukes som en hemmelighet.

**Viktig om tilgang:** Visitation-PIN er kun en lokal bekvemmelighetslås, ikke beskyttelse av data. Vite-variablene er offentlige, og alle med prosjektets offentlige nøkkel kan lese kalenderen og notatene direkte via Supabase. Meldinger er bare tilgjengelige for autentiserte kontoer, men alle slike kontoer kan lese og endre alle meldinger. Deaktiver offentlig registrering i Supabase Auth og opprett bare de betrodde foreldrekontoene. Ikke lagre sensitive opplysninger. Bruk aldri en service-role-nøkkel i klienten. Eksisterende egendefinerte, mer åpne RLS-policyer må også fjernes, siden Supabase kombinerer tillatende policyer.

Begge foreldrene kan åpne Meldinger fra konvolutten, sende korte meldinger og logge ut derfra. Nye meldinger synkroniseres via Supabase Realtime og innkommende meldinger markeres som lest når panelet er åpent. Mamma har ellers bare lesetilgang til kalenderen.

Administrator kan redigere dager og notater, eller lagre en 42-dagers turnus i Innstillinger. Startdatoen må være en mandag. Generering overskriver dagvalg i valgt periode, også med «Ingen», men beholder eksisterende notater. Kalenderendringer synkroniseres via Supabase Realtime.

Administrator åpner og lukker Innstillinger med tannhjulet i toppteksten. Seksjonene åpnes ved å trykke på overskriften, og er lukket hver gang Innstillinger åpnes.

Under Backup kan administrator laste ned eller importere en JSON-sikkerhetskopi, eller lagre og gjenopprette ett øyeblikksbilde i skyen. Gjenoppretting overskriver oppføringer med samme dato eller ID, men sletter ikke andre oppføringer. Gjenopprettingen skjer tabellvis; ved en feil kan noen tabeller allerede være endret. Oppbevar JSON-filer trygt: de inneholder kalenderdata og notater.

Reset Options kan slette alle lagrede dager og notater mens den lagrede 6-ukers turnusen beholdes, eller i tillegg slette alle ferier og aktiviteter. Turnusen og cloud backup beholdes ved begge nullstillingene.

Trykk på en dato for å se status og notat i kortet under kalenderen. Administrator kan også redigere den valgte dagen direkte i kortet.

I Innstillinger kan administrator legge til, redigere, flytte og slette ferier for Pappa eller Mamma. Begge datoer er inkludert, og ferien ligger oppå dagvalg og notater uten å endre dem. Ved overlapp vises den sist opprettede ferien. Prikken viser lagret dagvalg (grønn for Pappa eller byttedag, gul for Mamma); uten dagvalg vises ingen prikk. Gamle feriedager som allerede er lagret direkte i kalenderen blir ikke automatisk konvertert: deres tidligere overskrevne dagvalg og notater kan ikke gjenopprettes, og prikken viser fortsatt den faste grunnturnusen. De kan redigeres enkeltvis i dagskortet. Norske helligdager markeres med rød kant og navn i dagsdetaljene.

Administrator kan også legge til, redigere og slette ukentlige eller enkeltstående fritidsaktiviteter. Ukentlige aktiviteter kan begrenses med en valgfri inkluderende datoperiode. En turkis prikk markerer aktiviteter i kalenderen, med detaljer i dagskortet. Ferier og aktiviteter synkroniseres via Supabase Realtime.

Listen over kommende hendelser viser alle oppføringer fra i dag til og med 31. desember neste år: ferieperioder, enkeltaktiviteter, julaften, nyttårsaften, sommerferiefristen og spesielle byttedager eller egendefinerte notater. Vanlige turnusnotater og ukentlige aktiviteter vises ikke i listen.

I Innstillinger kan administrator også generere eller fjerne en fast årsplan for hvert år fra 2026 til 2031. Planen starter 18. desember 2026 og følger en seksukers turnus forankret 21. desember 2026, uavhengig av hvilke andre år som er generert. Årsgenerering erstatter både dagvalg og notater i den genererte perioden; fjerning sletter alle dager og notater i det valgte kalenderåret. Eksisterende data bekreftes før overskriving eller sletting.

Kjør `npm run build` for produksjonsbygg og `npm run preview` for å forhåndsvise det. På Vercel konfigureres de samme miljøvariablene og standard Vite-bygg brukes.
