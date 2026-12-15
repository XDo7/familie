# Visitation

En norsk familiekalender for samvær, byttedager og notater.

## Kom i gang

Bruk Node.js 22.12 eller nyere:

```sh
npm install
cp .env.example .env.local
npm run dev
```

Kjør `npm test` for enhetstestene og `npm run build` for produksjonsbygg. GitHub Actions kjører disse kontrollene (og eventuell lint) for alle pull requests og ved push til `main`. For å kreve at kontrollene består før fletting må repositoryets branch protection eller ruleset konfigureres separat.

Sett `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY` til prosjektets URL og offentlige anon/publishable-nøkkel. Kjør `supabase/schema.sql` i Supabase SQL Editor på et nytt prosjekt, og opprett en administrator i Supabase Auth. Sett eventuelt `VITE_FAMILY_PIN` til en firesifret kode (standard `1234`). Start utviklingsserveren på nytt etter endringer i miljøvariablene.

For eksisterende prosjekter, kjør `supabase/vacation-status-migration.sql` hvis den ikke allerede er kjørt, og deretter `supabase/overlays-migration.sql` én gang i SQL Editor før den nye versjonen tas i bruk.

For både nye og eksisterende prosjekter, kjør også `supabase/backup-migration.sql` én gang for å aktivere cloud backup.

Opprett foreldrekontoene i Supabase Auth med passord. Standardadressene er `pappa@visitation.local` og `mamma@visitation.local`; andre adresser konfigureres med henholdsvis `VITE_ADMIN_EMAIL` og `VITE_MAMMA_EMAIL`. Foreldrene velger rolle og skriver bare passord ved innlogging. Adressene må være ulike.

Kjør først `supabase/packing-migration.sql` og deretter `supabase/packing-lock-migration.sql` for pakkeliste, tilgang og Realtime. Kjør alltid låsemigrasjonen sist hvis den første migrasjonen kjøres på nytt. Eksisterende ting uten dato beholdes som låste ting på alle byttedager; ingen nye standardting opprettes. For å bruke låsefunksjonen må Pappa logge inn med `xdoseven@gmail.com`, og `VITE_ADMIN_EMAIL` må settes til denne adressen.

Kjør deretter `supabase/messages-migration.sql` for meldinger, Realtime og administratorbegrensede skrive- og backup-policyer. Hvis Pappa bruker en annen adresse enn standardadressen, endre `admin_email` i migrasjonen til samme adresse som `VITE_ADMIN_EMAIL` før SQL-en kjøres. Kjør migrasjonen på nytt ved endring av administratoradresse. Variablene er offentlige og må ikke brukes som hemmeligheter.

Kjør så `supabase/messages-reactions-migration.sql` for reaksjoner, sletting og automatisk opprydding. Migrasjonen sletter eldre meldinger hvis samtalen allerede har mer enn 100 meldinger.

Kjør deretter `supabase/messages-editing-migration.sql` for redigering og tilgangsbegrensning. Endre begge e-postadressene i funksjonen `parent_message_role` til de samme verdiene som `VITE_ADMIN_EMAIL` og `VITE_MAMMA_EMAIL` før SQL-en kjøres, og kjør migrasjonen på nytt hvis adressene endres.

Kjør til slutt `supabase/messages-admin-delete-migration.sql` for å la Pappa slette meldinger fra begge foreldre. Kjør denne på nytt etter eventuell gjenkjøring av `messages-editing-migration.sql`.

Kjør også `supabase/swaps-and-handover-migration.sql` for dagsbytter, henting og levering. Denne migrasjonen bruker foreldreadressene `xdoseven@gmail.com` og `mamma@visitation.local`; konfigurer tilsvarende `VITE_ADMIN_EMAIL` og `VITE_MAMMA_EMAIL`. Bare mottakeren kan svare på en forespørsel, og godkjenning lagrer svaret og dagsbyttet samlet.

**Viktig om tilgang:** Visitation-PIN er kun en lokal bekvemmelighetslås, ikke beskyttelse av data. Vite-variablene er offentlige, og alle med prosjektets offentlige nøkkel kan lese kalenderen og notatene direkte via Supabase. Alle autentiserte kontoer kan lese meldinger, men bare de konfigurerte foreldrekontoene kan endre dem. Deaktiver offentlig registrering i Supabase Auth og opprett bare de betrodde foreldrekontoene. Ikke lagre sensitive opplysninger. Bruk aldri en service-role-nøkkel i klienten. Eksisterende egendefinerte, mer åpne RLS-policyer må også fjernes, siden Supabase kombinerer tillatende policyer.

Begge foreldrene kan åpne Meldinger fra konvolutten, sende og redigere egne meldinger og reagere på innkommende meldinger. Mamma kan logge ut fra Meldinger, mens Pappa logger ut fra Innstillinger. Pappa kan velge «Rediger» i Meldinger for å slette meldinger fra begge foreldre. Samtalen beholder de 100 nyeste meldingene. Endringer synkroniseres via Supabase Realtime og innkommende meldinger markeres som lest når visningen er åpen. Mamma har ellers bare lesetilgang til grunnkalenderen.

I Meldinger kan foreldrene foreslå et dagsbytte og mottakeren godta eller avslå. Godtatte bytter ligger oppå grunnplanen uten å endre lagrede dager eller turnusen; ferie har fortsatt prioritet. Pappa kan fjerne dagsbyttet fra dagskortet. På byttedager kan begge foreldrene lagre henting og levering i dagskortet. Disse opplysningene kan leses av alle med prosjektets offentlige nøkkel, også uten innlogging. Kalenderens prikk viser grunnplanen under et dagsbytte.

### Pushvarsler for meldinger

Push krever HTTPS (eller localhost), nettleserstøtte og følgende oppsett:

1. Kjør `supabase/push-migration.sql` etter `messages-editing-migration.sql`. Foreldrerollene kontrolleres mot `parent_message_role()`, så e-postadressene der må være riktige.
2. Generer et VAPID-nøkkelpar, for eksempel med `npx web-push generate-vapid-keys`. Sett den offentlige nøkkelen som `VITE_VAPID_PUBLIC_KEY` i appens byggemiljø og bygg/deployer appen på nytt. Uten nøkkelen er varselknappen deaktivert.
3. Sett Edge Function-hemmelighetene `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (for eksempel `mailto:admin@visitation.app`) og `PUSH_WEBHOOK_SECRET` i Supabase. Bruk en lang, tilfeldig hemmelighet for webhooks. `SUPABASE_URL` og `SUPABASE_SERVICE_ROLE_KEY` er normalt tilgjengelige i Edge Functions. Den private nøkkelen, service-role-nøkkelen og webhook-hemmeligheten må aldri legges i Vite-variabler eller klientkode.
4. Deploy `notify-parent-message` med `supabase functions deploy notify-parent-message --no-verify-jwt`. Opprett en Supabase Database Webhook for `INSERT` på `public.parent_messages`, med POST til `https://<project-ref>.supabase.co/functions/v1/notify-parent-message` og HTTP-header `Authorization: Bearer <PUSH_WEBHOOK_SECRET>`. Funksjonen validerer selv denne hemmeligheten; uten den avvises forespørselen. Kontroller webhook- og funksjonslogger ved leveringsfeil. Gjentatte webhook-forsøk kan gi dupliserte varsler.
5. Hver forelder åpner Meldinger på sin egen enhet, trykker på bjellen og tillater varsler. På iOS/iPadOS 16.4 eller nyere må appen først legges til på Hjem-skjermen via **Del → Legg til på Hjem-skjerm** og åpnes derfra. Android støtter Chrome og installert PWA.

Varsler viser inntil 100 tegn av meldingen på enhetens låseskjerm. Slå dem av med bjellen på hver enhet; vanlig utlogging fjerner også abonnementet på den aktuelle enheten før økten avsluttes. Dersom oppryddingen feiler, blir utloggingen avbrutt slik at den kan forsøkes på nytt. Andre enheter påvirkes ikke. Abonnementer som push-tjenesten har utløpt, slettes automatisk.

Administrator kan redigere dager og notater, eller lagre en 42-dagers turnus i Innstillinger. Startdatoen må være en mandag. Generering overskriver dagvalg i valgt periode, også med «Ingen», men beholder eksisterende notater. Kalenderendringer synkroniseres via Supabase Realtime.

Lagrede dager, dagsbytter, ferier og aktiviteter mellomlagres i nettleserens localStorage og vises mens kalenderen oppdateres fra Supabase. Dataene kan derfor være utdaterte ved tilkoblingsfeil og blir liggende på enheten til nettleserdataene slettes. Mellomlagring er ikke tilgjengelig i alle nettlesermoduser.

Administrator åpner og lukker Innstillinger med tannhjulet i toppteksten. Seksjonene åpnes ved å trykke på overskriften, og er lukket hver gang Innstillinger åpnes.

Under Backup kan administrator laste ned eller importere en JSON-sikkerhetskopi, eller lagre og gjenopprette ett øyeblikksbilde i skyen. Gjenoppretting overskriver oppføringer med samme dato eller ID, men sletter ikke andre oppføringer. Gjenopprettingen skjer tabellvis; ved en feil kan noen tabeller allerede være endret. Oppbevar JSON-filer trygt: de inneholder kalenderdata og notater.

Backup omfatter ikke bytteforespørsler, dagsbytter eller henting og levering. Reset Options kan slette alle lagrede dager og notater mens den lagrede 6-ukers turnusen beholdes, eller i tillegg slette alle ferier og aktiviteter. Turnusen, cloud backup, dagsbytter og henting og levering beholdes ved begge nullstillingene.

Trykk på en dato for å se status og notat i kortet under kalenderen. Trykk på datooverskriften for å lukke eller åpne detaljene; de er åpne som standard. Administrator kan også redigere den valgte dagen direkte i kortet.

Pakkelisten i dagskortet gjelder valgt byttedag, eller neste byttedag fra i dag når en annen dag er valgt. Alle kan legge til og slette ulåste ting for denne dagen. Pappa kan låse ting for alle byttedager eller låse dem opp igjen for den valgte dagen; bare Pappa kan slette låste ting. Hver byttedag har egne avkryssinger, også for låste ting. Sletting fjerner tingens tidligere avkryssinger. Alle med prosjektets offentlige Supabase-nøkkel kan lese og endre ulåste ting og avkryssinger, også uten PIN; PIN beskytter ikke databasetilgang.

Øverst i dagskortet vises alltid dagens lokale samvær og neste bytte eller feriestart, uavhengig av valgt dato. Ferie overstyrer dagsbytte, som overstyrer lagret dagvalg; manglende dagvalg følger den faste seksukersturnusen fra 18. desember 2026 til og med 31. desember 2027. Administrator kan lagre enkeltdager også utenfor dette intervallet; «Fjern» lagrer dagen som ufordelt uten å endre andre dager. Eksisterende lagrede dager med status «Ingen», inkludert dager med bare notat, vises som ufordelt i stedet for å følge turnusen. Byttedager som dekkes av ferie eller dagsbytte vises ikke som kommende bytter. Søket dekker minst 180 dager fremover, eller frem til turnusstart når denne ligger lenger unna.

Trykk på logoen eller VISITATION i toppteksten for å gå tilbake til kalenderen og velge dagens lokale dato. Åpen redigering lukkes.

I Innstillinger kan administrator legge til, redigere, flytte og slette ferier for Pappa eller Mamma. Begge datoer er inkludert, og ferien ligger oppå dagvalg og notater uten å endre dem. Ved overlapp vises den sist opprettede ferien. Prikken viser lagret dagvalg (grønn for Pappa eller byttedag, gul for Mamma); uten dagvalg vises ingen prikk. Gamle feriedager som allerede er lagret direkte i kalenderen blir ikke automatisk konvertert: deres tidligere overskrevne dagvalg og notater kan ikke gjenopprettes, og prikken viser fortsatt den faste grunnturnusen. De kan redigeres enkeltvis i dagskortet. Norske helligdager markeres med rød kant og navn i dagsdetaljene.

Administrator kan også legge til, redigere og slette ukentlige eller enkeltstående fritidsaktiviteter. Ukentlige aktiviteter kan begrenses med en valgfri inkluderende datoperiode. En turkis prikk markerer aktiviteter i kalenderen, med detaljer i dagskortet. Ferier og aktiviteter synkroniseres via Supabase Realtime.

Bursdagene til Jason 22. januar, Pappa 6. mars og Mamma 13. september markeres hvert år i kalenderen og dagskortet uten å endre dagvalg, notater, ferier eller helligdager.

Listen over kommende hendelser viser alle oppføringer fra i dag til og med 31. desember neste år: ferieperioder, enkeltaktiviteter, de tre bursdagene, julaften, nyttårsaften, sommerferiefristen og spesielle byttedager eller egendefinerte notater. Vanlige turnusnotater og ukentlige aktiviteter vises ikke i listen.

I Innstillinger kan administrator også generere eller fjerne en fast årsplan for hvert år fra 2026 til 2031. Planen starter 18. desember 2026 og følger en seksukers turnus forankret 21. desember 2026, uavhengig av hvilke andre år som er generert. Årsgenerering erstatter både dagvalg og notater i den genererte perioden; fjerning sletter alle dager og notater i det valgte kalenderåret. Eksisterende data bekreftes før overskriving eller sletting.

Kjør `npm run build` for produksjonsbygg og `npm run preview` for å forhåndsvise det. På Vercel konfigureres de samme miljøvariablene og standard Vite-bygg brukes.
