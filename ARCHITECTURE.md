# My Daymark — Architettura

> *Make every day count.*

Documento di Fase 1: brand identity, architettura applicativa, modello dati, struttura delle pagine, componenti UI, criticità e decisioni. È un documento vivo: ogni decisione importante è registrata in fondo (ADR) con la sua motivazione.

---

## 1. Analisi degli asset e brand identity

### 1.1 Lettura del marchio

Il logo è composto da tre elementi:

| Elemento | Significato | Uso nell'interfaccia |
|---|---|---|
| **Sei raggi** colorati che formano un arco (alba) | Le parti della giornata, le abitudini diverse che la compongono | Spettro dei colori di categoria; segmenti dei progress ring; heatmap |
| **Il nastro** blu → indaco → viola → rosa → arancio che chiude il cerchio | Continuità, la giornata che si chiude | Gradiente primario ("Daymark gradient") per il Progress Ring principale e gli elementi hero |
| **Il check** che esce dal cerchio verso l'alto a destra | Completamento, slancio verso il domani | Feedback di completamento, animazione "day closed" |

Il wordmark usa un sans geometrico bold, con "My" in blu e "Daymark" in navy quasi nero. Il payoff è in un geometrico light/regular; i tre pilastri (HABITS · PROGRESS · CONSISTENCY) sono in maiuscoletto spaziato blu.

Gli asset originali sono in `docs/brand/`; le icone derivate (PWA, favicon) in `public/brand/`.

### 1.2 Palette

Colori campionati direttamente dai pixel dell'icona (non inventati):

| Token | Hex | Origine | Ruolo |
|---|---|---|---|
| `lime` | `#84CB13` | raggio 1 | Categoria Health & Wellness |
| `lagoon` | `#06B5D2` | raggio 2 | Categoria Nutrition / idratazione |
| `amber` | `#FEB702` | raggio 3 | Categoria Learning & Knowledge, highlight |
| `ember` | `#FF7F2D` | raggio 4 | Categoria Fitness & Sport, streak |
| `rose` | `#FF3A6C` | raggio 5 / nastro | Categoria Personal Care, accento caldo |
| `royal` | `#2463EB` | nastro / "My" | **Primario**: azioni, link, focus |
| `indigo` | `#413DC5` | nastro | Categoria Productivity |
| `violet` | `#7B4AE2` | nastro | Categoria Mindfulness |
| `ink` | `#101C32` | wordmark "Daymark" | Testo primario light mode |
| `paper` | `#F9FAFC` | sfondo lockup | Sfondo light mode |

Regole:

- **Un solo primario** (`royal`). I colori dello spettro identificano categorie e abitudini, non stati.
- Il **Daymark gradient** (`royal → violet → rose → ember → amber`) è riservato agli elementi che rappresentano "la giornata" (Progress Ring, completamento giornaliero, celebrazioni). Mai su pulsanti generici.
- Stati semantici derivati dalla palette: success = `lime` scurito, warning = `amber`, danger = `rose`.
- Dark mode: sfondo navy profondo derivato da `ink` (`#0A1122`), superfici `#111B30`/`#16223B`; i colori dello spettro restano saturi (funzionano bene su navy).

### 1.3 Tipografia

- **Outfit** (geometrico, molto vicino al wordmark) per titoli, numeri grandi, metriche.
- **Inter** per testo e UI densa.
- Numeri con `tabular-nums` in tutte le metriche.
- Font self-hosted tramite `next/font` (scaricati in build, nessuna richiesta a Google a runtime).

### 1.4 Linguaggio visivo

- Card con raggio 20–24 px, bordi sottili (1 px, 6–8% di opacità), ombre morbide solo in light mode.
- Illustrazioni delle abitudini in **SVG custom animati** (niente emoji, niente stock): bottiglia che si riempie, libro che si sfoglia, anello passi, tre slot spazzolino, rituale skin, piatto, scudo "streak" per le avoidance.
- Micro-animazioni in CSS (transizioni su `transform`/`opacity`, onda dell'acqua, burst al completamento); rispetto di `prefers-reduced-motion`.
- Tono: incoraggiante, mai punitivo. Un giorno negativo è "un giorno di pausa", non un fallimento.

---

## 2. Architettura applicativa

### 2.1 Panoramica

```
                ┌──────────────────────────────────────────────┐
 Browser ─────▶ │ Reverse proxy (Caddy o quello già sul NUC)   │ TLS
 (desktop/PWA)  └───────────────┬──────────────────────────────┘
                                │ http (rete Docker interna)
                ┌───────────────▼──────────────────────────────┐
                │ app: Next.js 16 (App Router, standalone)     │
                │  ├─ UI (RSC + Client Components)             │
                │  ├─ Server Actions / Route Handlers (/api)   │
                │  ├─ Domain services (habits, tracking, ...)  │
                │  └─ Drizzle ORM                               │
                └───────────────┬──────────────────────────────┘
                                │ rete Docker interna (mai esposta)
                ┌───────────────▼──────────┐   ┌───────────────┐
                │ PostgreSQL (volume)      │◀──│ backup (cron  │
                └──────────────────────────┘   │ pg_dump)      │
                                               └───────────────┘
```

Un solo deployment, un solo processo applicativo, moduli ben separati. Niente microservizi, niente Kubernetes.

### 2.2 Stack

| Area | Scelta | Note |
|---|---|---|
| Framework | **Next.js 16.5** (App Router, Turbopack, Cache Components) | Versione attuale al momento dello scaffolding |
| Linguaggio | TypeScript strict | |
| Stile | Tailwind CSS v4 + design token CSS | Token in `globals.css` (`@theme`) |
| Componenti | Primitive in stile shadcn/ui scritte nel progetto | Radix aggiunto solo per primitive complesse (Dialog, Popover, Dropdown) quando servono |
| Grafici | Recharts per serie temporali; SVG custom per Progress Ring e Heatmap | |
| Icone | lucide-react | |
| Validazione | Zod, condivisa tra Server Actions, API e form | |
| ORM / DB | Drizzle ORM + drizzle-kit (migrazioni SQL versionate) su PostgreSQL | Versione PG da verificare sul NUC (vedi §8) |
| Auth | Implementazione interna: password **argon2id**, sessioni in DB, cookie `HttpOnly; Secure; SameSite=Lax` | Nessun provider esterno |
| Offline | Service Worker scritto a mano + IndexedDB (`idb`, ~1 KB) | Outbox con chiavi idempotenti |
| Test | Vitest (unit/integrazione, DB reale in container), Playwright (E2E, offline, responsive) | |
| Deploy | Docker (immagine standalone multi-stage), Docker Compose | |

### 2.3 Struttura del codice

```
src/
  app/
    (auth)/login/                 # pagina di accesso
    (app)/                        # area autenticata, shell con sidebar/bottom-nav
      today/                      # Daily Tracking (start_url della PWA)
      dashboard/
      habits/  habits/[id]/
      analytics/
      library/  library/[id]/
      settings/
    api/                          # Route Handlers: sync offline, health, book search proxy
    manifest.ts                   # Web App Manifest
  components/
    ui/                           # primitive (Button, Card, Badge, Segmented, Skeleton...)
    brand/                        # Logo, wordmark, gradient defs
    shell/                        # Sidebar, BottomNav, Header
    habits/visuals/               # WaterBottle, BookProgress, StepsRing, TeethSlots, ...
    tracking/                     # HabitCard, QuickAdd, DayStrip, CompletionBurst
    dashboard/                    # ProgressRing, WeeklyBars, Heatmap, StreakList, ...
  lib/
    domain/                       # tipi, regole di scoring, streak, scheduling (puro, testabile)
    db/                           # schema Drizzle, client, migrazioni
    services/                     # habits, tracking, analytics, library, achievements, auth
    validation/                   # schemi Zod
    offline/                      # IndexedDB, outbox, sync client
    demo/                         # dati demo (solo seed / prototipo)
```

Regola: **la logica di dominio (scoring, streak, scheduling) è in funzioni pure** in `lib/domain`, usate identiche dal server (analytics) e dal client (aggiornamento ottimistico offline). È il punto più testato.

### 2.4 Flusso dei dati

- **Letture**: Server Components leggono dai services (Drizzle) — dashboard e analytics sono calcolate lato server.
- **Scritture**: Server Actions validate con Zod; ogni action verifica la sessione e l'ownership (`user_id`).
- **Today / tracking**: il client applica l'aggiornamento in modo **ottimistico** e scrive in un'outbox IndexedDB; un sync client invia l'outbox a `POST /api/sync` (anche quando online, così il percorso è unico e sempre esercitato).

---

## 3. Modello delle abitudini

### 3.1 Tipologia (semantica di scoring) vs. visual (presentazione)

Separare *come si misura* da *come si disegna* rende il sistema flessibile senza esplodere in casi speciali.

| `type` | Valore giornaliero | Completo quando | Esempi |
|---|---|---|---|
| `boolean` | 0/1 | valore = 1 | Mangiare sano, vitamine |
| `quantity` | somma di inserimenti (unità libera: ml, passi, pagine) | somma ≥ target | Acqua 2.000 ml, 10.000 passi |
| `counter` | numero di occorrenze, opzionalmente con **slot** etichettati | count ≥ target | Denti ×3 (Mattina/Pomeriggio/Sera) |
| `duration` | minuti | minuti ≥ target | Meditazione 10 min |
| `checklist` | insieme di step completati | tutti gli step (o soglia) | Skin routine morning/evening |
| `avoidance` | stato del giorno: `kept` / `violated` / non registrato | `kept` (o auto-conferma a fine giornata se attiva) | No alcol, no fumo |
| `frequency` | occorrenze nel periodo (settimana ISO o N giorni) | count periodo ≥ target | Corsa 3×/settimana |

`visual` sceglie il componente: `water_bottle`, `book`, `steps_ring`, `tooth_slots`, `skin_ritual`, `plate`, `shield_streak`, `ring` (generico), `week_dots` (frequency). Ogni tipo ha un visual di default; l'utente può cambiarlo tra quelli compatibili.

### 3.2 Scheduling e giorni "non previsti"

`habit_schedules` definisce quando un'abitudine è **prevista**: ogni giorno, giorni della settimana specifici, o per periodo (frequency). Un giorno non previsto **non entra nel denominatore** delle statistiche: non è mai un fallimento. Lo stesso vale per i giorni in cui l'abitudine era sospesa o non ancora iniziata.

### 3.3 Score giornaliero

```
score(giorno) = media, sulle abitudini previste quel giorno, di min(valore / target, 1)
```

- Boolean/avoidance contano 0 o 1; quantità parziali contano in proporzione (1.300/2.000 ml = 0,65).
- Le `frequency` non penalizzano il singolo giorno: contribuiscono al giorno solo se registrate (bonus), e hanno un proprio score settimanale.
- "Giorno completato" = score ≥ soglia configurabile (default 100%); "giorno buono" ≥ 80% — usato per streak globali indulgenti.

### 3.4 Streak, senza ansia

- Streak per abitudine: giorni *previsti* consecutivi completati (i giorni non previsti non interrompono).
- Avoidance: giorni dall'ultima violazione + storico delle violazioni; una violazione **non cancella** nulla, chiude la serie e ne apre una nuova; il record resta.
- **Rest token** (opzionale, default 1 a settimana): un giorno mancato può essere "protetto" senza interrompere la streak globale. Coerente con "la continuità conta più della perfezione".

---

## 4. Database

### 4.1 Principi

1. **Lo storico non si riscrive.** Le modifiche a un'abitudine creano una nuova *versione* con `effective_from`; ogni giorno registrato porta lo **snapshot** dei parametri validi in quel giorno (target, unità, tipo).
2. **Le registrazioni sono eventi append-only** (`progress_entries`) con un id generato dal client: questo rende la sincronizzazione offline idempotente (un retry non duplica) e commutativa (l'ordine di arrivo non conta). La correzione di un errore è un evento di compensazione o un soft-delete, mai una cancellazione silenziosa.
3. **`daily_progress` è un aggregato** ricalcolato in transazione dagli eventi: veloce da leggere per dashboard e heatmap, sempre ricostruibile.
4. **Date locali esplicite**: ogni evento ha `occurred_at timestamptz` e `local_date date` calcolata nel timezone dell'utente (default `Europe/Rome`) al momento dell'evento. Le statistiche lavorano su `local_date`; il cambio ora legale non sposta i giorni.

### 4.2 Tabelle

Tutte con `id uuid` (v7, ordinabile), `created_at`, `updated_at` dove ha senso, FK con `ON DELETE` esplicito.

**users** — `email` con indice unique su `lower(email)`, `password_hash`, `display_name`, `timezone` (default `Europe/Rome`), `is_demo bool`.

**sessions** — `user_id → users`, `token_hash` (sha-256 del token, il token in chiaro esiste solo nel cookie), `expires_at`, `last_seen_at`, `user_agent`. Indice su `token_hash`.

**user_settings** — `user_id PK`, `theme` (`system|light|dark`), `week_start` (1 = lunedì), `day_complete_threshold`, `rest_tokens_per_week`, `locale`, `units`.

**categories** — `user_id`, `name`, `color_token`, `icon`, `sort_order`, `is_system`. Unique `(user_id, name)`. Le 8 categorie iniziali sono create al primo accesso.

**habits** — identità stabile: `user_id`, `category_id`, `name`, `description`, `icon`, `color_token`, `status` (`active|paused|archived`), `sort_order`, `linked_book_id` (nullable, per Reading), `template_key`, `deleted_at` (soft delete). Indici `(user_id, status)`.

**habit_versions** — parametri versionati: `habit_id`, `effective_from date`, `effective_to date null`, `type`, `visual`, `target numeric`, `unit`, `config jsonb` (quick-add, slot, step checklist, auto-conferma avoidance), validato da Zod per tipo. Unique `(habit_id, effective_from)`; la non sovrapposizione degli intervalli è garantita dal service (che chiude la versione corrente nella stessa transazione).

**habit_schedules** — `habit_version_id`, `kind` (`daily|weekdays|frequency`), `weekdays smallint[]`, `period` (`week|month|days`), `period_target`, `start_date`, `end_date`.

**habit_pauses** — `habit_id`, `from_date`, `to_date`: periodi di sospensione (esclusi dal denominatore).

**progress_entries** — eventi: `id uuid` (generato dal client = chiave di idempotenza), `user_id`, `habit_id`, `local_date`, `occurred_at`, `kind` (`add|set|check|uncheck|slot|step|violation|kept`), `value numeric`, `slot_key`, `note`, `source` (`web|pwa|offline|import`), `device_id`, `deleted_at`. Indici `(habit_id, local_date)`, `(user_id, local_date)`.

**daily_progress** — aggregato + snapshot: `user_id`, `habit_id`, `local_date`, `habit_version_id`, `scheduled bool`, `target_snapshot`, `unit_snapshot`, `type_snapshot`, `value`, `ratio numeric(5,4)`, `completed bool`, `state` (`kept|violated|null` per avoidance), `slots jsonb`. PK `(habit_id, local_date)`; indice `(user_id, local_date)`.

**habit_streaks** — cache ricalcolabile: `habit_id PK`, `current_length`, `current_start`, `best_length`, `best_start`, `best_end`, `last_violation_date`, `computed_through`.

**achievements** — catalogo: `key unique`, `name`, `description`, `tier`, `icon`, `rule jsonb`.
**user_achievements** — `user_id`, `achievement_id`, `unlocked_at`, `context jsonb`. Unique `(user_id, achievement_id)`.
**personal_records** — `user_id`, `habit_id null`, `kind` (`best_streak|best_week|max_value`), `value`, `achieved_on`.

**books** — `user_id`, `title`, `authors text[]`, `isbn13`, `cover_url`, `cover_cached_path`, `total_pages`, `current_page`, `status` (`to_read|reading|completed|abandoned`), `started_on`, `finished_on`, `rating smallint check 1..5`, `review`, `notes`, `source` (`manual|openlibrary|googlebooks`), `external_id`.
**reading_sessions** — `book_id`, `user_id`, `local_date`, `pages_read`, `from_page`, `to_page`, `minutes`, `progress_entry_id → progress_entries` (legame con l'obiettivo Reading).

**sync_receipts** — `device_id`, `user_id`, `last_ack_at`: diagnostica sincronizzazione.

### 4.3 Transazioni chiave

- *Registrare un progresso*: `INSERT progress_entries ... ON CONFLICT (id) DO NOTHING` → ricalcolo `daily_progress` del giorno → aggiornamento `habit_streaks`. Tutto in una transazione, serializzata per utente con `pg_advisory_xact_lock`.
- *Pagine lette con libro collegato*: un'unica transazione crea `progress_entry` + `reading_session` + aggiorna `books.current_page`; se `current_page = total_pages` propone/effettua il passaggio a `completed` e sblocca eventuali achievement (Bookworm).
- *Modificare il target*: chiude la versione corrente (`effective_to = oggi − 1` oppure oggi stesso, a scelta dell'utente) e ne apre una nuova. I `daily_progress` passati non vengono toccati.


### 4.4 Implementazione di Fase 3 — scostamenti dal disegno

- **`daily_summaries` non esiste.** Lo score giornaliero, la heatmap e i trend sono calcolati dalle stesse funzioni pure di `lib/domain` a partire da `daily_progress` (400 giorni) e dagli eventi recenti (14 giorni), lato client e lato server (ADR-010).
- **Niente `citext` né `EXCLUDE USING gist`:** nessuna estensione PostgreSQL richiesta, così lo schema gira identico su qualsiasi PG ≥ 14 e su PGlite nei test.
- **`progress_entries.kind`** è `add|set|check|slot|kept|violated|clear`; l'annullamento è un evento inverso (`inverseEntry`), mai una cancellazione.
- **`personal_records` e `sync_receipts`** sono rimandati alle fasi 5 e 4.
- **Stato di un'abitudine** derivato da `habit_pauses` ed `end_date` (archiviare = fissare `end_date`), così pause e archiviazioni non alterano i giorni passati.
- **Finestra di modifica:** 400 giorni indietro, 1 giorno avanti (`EDIT_WINDOW_DAYS`).

---

## 5. PWA e offline

Implementato in Fase 4 senza dipendenze aggiuntive.

- **Manifest** (`app/manifest.ts`): nome, icone 192/512 + maskable, `start_url: /today?source=pwa`, `display: standalone`, shortcut Today e Dashboard.
- **Service Worker** (`public/sw.js`, scritto a mano, registrato solo in produzione o con `NEXT_PUBLIC_ENABLE_SW=1`):
  - `/_next/static`, `/_next/image`, `/brand`: cache-first (nomi con hash).
  - Navigazioni verso le pagine dell'app: network-first; l'ultima copia valida è servita offline. Le pagine mai aperte ricadono su `/offline`.
  - `/api/*`, richieste RSC/prefetch, Server Action e tutto ciò che non è GET non passano dal SW.
  - Dopo il login la shell chiede al SW di pre-caricare Today, Dashboard, Habits e Settings (`WARM`).
  - Aggiornamenti: il nuovo SW resta in attesa e l'app mostra "A new version is ready · Reload" (nessun reload a sorpresa).
- **Next.js `experimental.useOffline`**: navigazioni e Server Action (es. salvare un'abitudine) restano in attesa e ripartono da sole al ritorno della rete; `useOffline()` alimenta il banner offline.
- **IndexedDB** (`lib/client/offline-db.ts`), per utente:
  - **outbox**: eventi non ancora confermati da `/api/sync`; sopravvivono a reload e chiusura dell'app.
  - **snapshot**: l'ultimo stato confermato dal server (abitudini, 400 giorni di aggregati, libri) con l'ora del server. Se la pagina arriva dalla cache del SW, lo snapshot più recente sostituisce i dati incorporati nell'HTML.
- **Sync**: batch `POST /api/sync` (idempotente) all'inserimento, all'evento `online`, al ritorno in primo piano e con backoff (2–32 s) dopo un errore. Una richiesta senza risposta (rete assente o server irraggiungibile) conta come offline, non come errore. Background Sync API non usata: iOS non la supporta e il backoff copre il caso.
- **Conflitti**: gli eventi sono commutativi (somme, set di slot) e il server ricalcola il giorno, quindi non ci sono conflitti sui progressi. Le modifiche alle abitudini restano online (Server Action con retry).
- **Privacy**: le pagine in cache contengono dati personali. Sign-out cancella cache delle pagine, outbox e snapshot (con conferma se ci sono modifiche non sincronizzate). Nulla viene inviato a terzi.


### 5.1 Library, achievement e analytics (Fase 5)

- **Library** (`/library`, `/library/add`, `/library/[id]`): scaffali Reading / To read / Finished / Set aside, valutazione, recensione, note, sessioni di lettura. "I'm on page N" sposta il segnalibro: se il libro è collegato a un'abitudine Reading attiva, la differenza viene registrata su quell'abitudine (stessa transazione di `recordEntries`, quindi abitudine, streak e libro restano allineati); altrimenti si aggiornano libro e `reading_sessions` direttamente. Il libro passa a *Finished* all'ultima pagina.
- **Ricerca libri**: `GET /api/books/search` interroga Open Library dal server (solo il testo cercato, nessun dato dell'account), con rate limit per utente e cache in memoria di 10 minuti. Le copertine passano dall'image optimizer di Next.js (`images.remotePatterns` limitato a `covers.openlibrary.org`): il browser non contatta mai Open Library. Google Books non è usato (ADR-013).
- **Achievement**: catalogo in codice (`lib/domain/achievements.ts`, 13 traguardi bronze/silver/gold) valutato dalle stesse funzioni pure di Today/Dashboard; gli sblocchi sono salvati in `user_achievements` e restano anche quando la finestra di 400 giorni si sposta (ADR-012). Valutazione dopo ogni sync e al caricamento dell'app; notifica "Achievement unlocked" una sola volta per dispositivo, separata dal toast con Undo.
- **Analytics** (`/analytics`): periodo 30 giorni / 3 mesi / 12 mesi, confronto con il periodo precedente quando i dati lo coprono, trend (giornaliero con media 7 giorni, settimanale su 12 mesi), ritmo per giorno della settimana, tabella per abitudine con mini-barre settimanali, categorie, record personali, elenco completo degli achievement. Tutto calcolato lato client da `lib/domain/analytics.ts`.

---

## 6. Sicurezza e privacy

- Password con **argon2id** (parametri OWASP), rate limiting sul login (per IP + account), messaggi d'errore non enumerativi.
- Sessioni server-side, token random 256 bit, cookie `HttpOnly; Secure; SameSite=Lax`, rotazione al login, scadenza scorrevole, revoca da Settings.
- Ogni Server Action/Route Handler passa per `requireUser()`; ogni query filtra per `user_id` (helper nei services, mai query "nude").
- Server Actions: protezione CSRF nativa di Next (controllo Origin); Route Handler mutativi con la stessa verifica.
- Header di sicurezza (CSP, HSTS via proxy, `X-Content-Type-Options`, `Referrer-Policy`).
- Configurazione solo via environment (`.env`, mai committato; `.env.example` versionato).
- PostgreSQL **solo sulla rete Docker interna**, nessuna porta pubblicata.
- Ricerca libri: richieste a Open Library fatte **dal server** (proxy `/api/books/search`), così il browser non contatta servizi terzi; si inviano solo i termini di ricerca. Copertine salvate in cache locale.
- Backup giornalieri `pg_dump -Fc` con retention (7 giornalieri, 4 settimanali, 6 mensili), restore testato su database vuoto.

---

## 7. Pagine e componenti principali

| Pagina | Desktop | Mobile (PWA) | Componenti chiave |
|---|---|---|---|
| Login | split: brand a sinistra, form a destra | form centrato con logo | `Logo`, `AuthForm` |
| **Today** | griglia di card abitudine, colonna con riepilogo | lista verticale di card, quick-add a una mano | `DayStrip`, `HabitCard` + visual, `QuickAdd`, `CompletionBurst` |
| **Dashboard** | header, overview + Progress Ring, weekly, monthly, heatmap, performance, streak, attività recenti | stesse sezioni impilate | `ProgressRing`, `WeeklyBars`, `MonthlyTrend`, `Heatmap`, `HabitPerformance`, `StreakList`, `ActivityTimeline` |
| Habits | elenco per categoria, filtri stato | elenco con azioni swipe | `HabitRow`, `HabitEditor` (wizard per tipo), `TemplatePicker` |
| Habit Detail | trend, calendario, storico versioni | idem impilato | `HabitTrend`, `HabitCalendar`, `VersionTimeline` |
| Analytics | selettore periodo + 8 grafici | grafici a scorrimento | `PeriodPicker`, chart Recharts |
| Goals | obiettivi attivi/archiviati in card con stato e avanzamento; dettaglio con grafico, rilevazioni, abitudini collegate | pillole Abitudini/Obiettivi in alto (la tab Habits copre entrambe) | `GoalsView`, `GoalForm`, `GoalDetail` |
| My Library | libro in lettura, scaffale completati, wishlist | tab | `BookCover`, `ReadingProgress`, `BookSearch` |
| Settings | profilo, tema, categorie, sessioni, export | idem | |

Navigazione: sidebar su desktop (≥ 1024 px), **bottom navigation** su mobile (Today · Dashboard · Habits · Library · Profile), con il pulsante principale sempre raggiungibile col pollice.

---

### 7.1 Obiettivi

Gli obiettivi (`goals`, `goal_entries`) sono risultati misurati ogni tanto, non ogni giorno; le abitudini sono il modo per arrivarci e possono essere collegate (se ne mostra la costanza su 4 settimane).

- **Raggiungere un valore** (es. peso): valore di partenza, valore da raggiungere, ritmo a settimana facoltativo. Si confronta la **media dei 7 giorni** (un valore per giorno) con la retta del piano; "in linea" entro un quarto del ritmo settimanale. Il ritmo reale è una regressione sulle ultime 4 settimane. Le pesate possono arrivare dalla bilancia Garmin (una al giorno, `source = garmin`, upsert per giorno).
- **Accumulare ogni periodo** (es. risparmio): una cifra per settimana o mese, inserita a mano; si mostrano il periodo corrente, lo storico (12 periodi) e i periodi raggiunti di fila.

La logica è pura in `src/lib/domain/goals.ts` (testata in `tests/goals.test.ts`). Nessun collegamento a servizi finanziari.

## 8. Criticità e punti aperti

| # | Tema | Rischio | Mitigazione |
|---|---|---|---|
| 1 | **Ambiente NUC sconosciuto** | conflitti di porte, PostgreSQL esistente, reverse proxy già presente | Analisi read-only prima di qualsiasi deploy (vedi checklist §9). Nessuna modifica a servizi esistenti senza conferma. |
| 2 | Versione PostgreSQL | PG 18 potrebbe non esserci; usare il PG esistente o uno dedicato? | Default proposto: **container PostgreSQL dedicato** (isolamento, backup semplici, nessun impatto sull'esistente). Alternativa: database + ruolo dedicati sul PG esistente. Decisione da confermare. |
| 3 | Next.js 16 / Cache Components | API diverse da versioni precedenti; `Date.now()` nei render richiede gestione esplicita | La documentazione locale (`node_modules/next/dist/docs`) è la fonte di verità; data "oggi" calcolata sul server con `connection()` o lato client dopo il mount. |
| 4 | iOS PWA | niente Background Sync, storage che può essere ripulito | Sync all'apertura, IndexedDB come cache (il server resta fonte di verità), avviso se lo storage non è persistente. |
| 5 | Offline e duplicati | doppio invio | Id evento generato dal client + `ON CONFLICT DO NOTHING`. |
| 6 | Timezone e mezzanotte | evento alle 00:30 registrato "ieri"? | `local_date` scelta esplicitamente dal client (selettore giorno) e validata (± 1 giorno dalla data server). |
| 7 | Versionamento | complessità nelle query storiche | Snapshot in `daily_progress`: le statistiche non devono mai risalire alle versioni. |
| 8 | API libri | disponibilità di Open Library | Inserimento manuale sempre possibile; Google Books come fallback opzionale (richiede API key). |

---

## 9. Checklist di analisi del NUC (prima del deploy, solo lettura)

```bash
uname -a; lsb_release -a; nproc; free -h; df -h
docker version; docker compose version; docker ps --format '{{.Names}}\t{{.Ports}}'
ss -tulpn                                     # porte in uso
psql --version; sudo -u postgres psql -c '\l' -c '\du'   # se PG nativo
docker ps | grep -i -E 'postgres|caddy|traefik|nginx'
ls /etc/caddy /etc/nginx 2>/dev/null          # reverse proxy esistenti
```

L'esito determinerà: porta interna dell'app, integrazione con il reverse proxy esistente (aggiunta di un solo site block / router, senza toccare gli altri), scelta PG (§8 #2).

---

## 10. Piano di rilascio

| Fase | Contenuto | Stato |
|---|---|---|
| 1 | Analisi, brand, architettura (questo documento) | ✅ |
| 2 | Prototipo visuale funzionante di **Dashboard** e **Today** (dati demo in memoria/localStorage, stessa logica di dominio che userà il backend) | ✅ prima versione |
| 3 | DB + Drizzle + auth + services + collegamento delle pagine, gestione abitudini, impostazioni, test di dominio e integrazione | ✅ |
| 4 | PWA: manifest, SW, IndexedDB, sync | ✅ |
| 5 | Library, achievement, analytics completi, animazioni | ✅ |
| 6 | Hardening, test, pacchetto di deploy (Docker, Compose, backup, smoke test) | ✅ pacchetto pronto · ⏳ installazione sul NUC (in attesa di accesso e scelta del database) |

---

## 11. Decisioni architetturali (ADR)

**ADR-001 — Monolite modulare Next.js.** Un'unica app con UI e API. Motivo: un utente, un server; un deploy, un log, un'immagine. I moduli in `lib/services` hanno confini netti e potrebbero essere estratti in futuro se mai servisse.

**ADR-002 — Eventi append-only + aggregato giornaliero.** Motivo: storico inalterabile, sync offline idempotente, statistiche veloci. Costo: una tabella in più e un ricalcolo per scrittura (trascurabile a questa scala).

**ADR-003 — Versionamento delle abitudini + snapshot nel giorno.** Motivo: requisito esplicito che i target storici non cambino. Le query statistiche leggono solo `daily_progress`.

**ADR-004 — `type` separato da `visual`.** Motivo: la semantica di scoring resta piccola e testabile, mentre la parte visuale può crescere liberamente (nuove illustrazioni senza toccare le statistiche).

**ADR-005 — Auth interna invece di una libreria.** Motivo: un singolo utente, nessun provider esterno; ~200 righe controllabili (argon2id + sessioni DB) contro una dipendenza grande. Struttura pronta per più utenti.

**ADR-006 — Service Worker scritto a mano.** Motivo: le soluzioni PWA per Next sono spesso in ritardo sulle major (siamo su Next 16.5); un SW di ~150 righe con strategie esplicite è più prevedibile e testabile.

**ADR-007 — Componenti UI nel progetto, stile shadcn.** Motivo: shadcn/ui è "copia il codice", non una dipendenza; scriverli direttamente sui token del brand evita di combattere uno stile di default. Radix entra solo per Dialog/Popover/Dropdown (accessibilità).

**ADR-008 — Open Library come sorgente primaria per i libri, via proxy server.** Motivo: nessuna API key, open data, nessun contatto diretto browser→terzi.

**ADR-009 — Prototipo di Fase 2 con dati demo lato client.** Motivo: il brief chiede di valutare il design prima del backend. Il prototipo usa già i tipi e le funzioni di `lib/domain` (scoring, streak), così il passaggio al DB sostituisce solo la sorgente dati. I dati demo sono marcati (`isDemo`, banner "Demo data") e verranno usati solo per il seed.

**ADR-010 — Analytics calcolate dalle funzioni di dominio condivise, non da tabelle di riepilogo.** Motivo: per un utente (o pochi) 400 righe per abitudine sono poche; un riepilogo persistito andrebbe invalidato a ogni modifica di versione, pausa o schedule. `daily_progress` resta l'unica cache, ricostruibile con `rebuildAggregates`. Se servirà, un riepilogo si aggiunge senza cambiare il modello.

**ADR-011 — Sviluppo locale su un'istanza PostgreSQL privata.** Motivo: il brief vieta di toccare le installazioni esistenti. In sviluppo si usa un cluster dedicato in `.data/pg` (porta 54329, solo localhost, `npm run db:local:start`), separato da ogni servizio PostgreSQL già presente. I test usano PGlite in memoria con le migrazioni reali. Sul NUC la scelta (container dedicato o database/ruolo su PG esistente) resta da confermare.

**ADR-012 — Achievement: catalogo in codice, sblocchi persistiti.** Motivo: le regole sono funzioni pure testabili e condivise con l'interfaccia (barre di avanzamento senza chiamate al server); la tabella `achievements` è uno specchio del catalogo aggiornato all'avvio, `user_achievements` rende permanente ciò che è stato raggiunto. Niente punti, classifiche o penalità: solo traguardi, coerenti con il tono "senza ansia".

**ADR-013 — Open Library tramite proxy server, niente Google Books.** Motivo: Open Library non richiede chiavi né account; passando dal server il dispositivo dell'utente non espone IP e abitudini di lettura a terzi, e il brief chiede di non inviare dati personali all'esterno. Google Books richiederebbe una chiave API e aggiungerebbe un secondo fornitore senza un bisogno concreto; si può aggiungere dietro la stessa interfaccia `searchOpenLibrary` se servirà.

**ADR-014 — CSP con `'unsafe-inline'` per gli script, niente nonce.** Motivo: Next.js trasmette i dati RSC come script inline e i nonce richiedono il rendering dinamico di ogni pagina, incompatibile con le shell prerenderizzate (Partial Prerendering) su cui si basano velocità e uso offline. L'SRI sperimentale non copre gli script inline. Mitigazioni: nessun HTML generato dall'utente (React esegue sempre l'escape), unico script inline nostro è il tema (costante), `connect-src`, `form-action`, `frame-ancestors`, `object-src` e `base-uri` ristretti, copertine solo da `covers.openlibrary.org` via image optimizer.

**ADR-015 — Deploy: un'immagine, Compose, database su rete interna.** Immagine `node:22-bookworm-slim` multi-stage (output `standalone`, utente non root, filesystem read-only, `cap_drop: ALL`, healthcheck). Le migrazioni girano come servizio one-shot prima dell'app, gli script (migrazioni, creazione utente) sono preconfezionati con esbuild per non portare TypeScript in produzione. PostgreSQL dedicato su una rete Docker `internal` senza uscita e senza porte pubblicate; backup notturni con `pg_dump` e retention. Proxy TLS opzionale (Caddy) per non sovrapporsi a un proxy già presente sul NUC. Il client del database si connette al primo utilizzo, così l'immagine si costruisce senza segreti. Guida: `deploy/DEPLOY.md`.

**ADR-016 — Lingue: catalogo tipizzato in codice, lingua salvata sull'account.** Italiano e inglese, senza librerie esterne. I testi stanno in `src/lib/i18n/messages/*` (un file per area); l'inglese è la fonte e ogni altra lingua è tipizzata su di esso, quindi una stringa mancante è un errore di compilazione. Plurali e interpolazioni sono funzioni. Date e numeri passano da `Intl` (`src/lib/i18n/format.ts`), i giorni di calendario sempre formattati a mezzanotte UTC. La scelta è salvata in `user_settings.locale` (colonna già presente, nessuna migrazione), quindi vale su tutti i dispositivi e sopravvive al logout; un cookie non sensibile `daymark_locale` (400 giorni) tiene allineate le pagine pubbliche (accesso, offline) e viene riscritto al login con la lingua dell'account. Da disconnessi vale il cookie, poi `Accept-Language`. Il provider client riceve solo il codice lingua; il layout radice resta prerenderizzato e `<html lang>` viene aggiornato sul client. I dati inseriti dall'utente (nomi di abitudini, libri, categorie rinominate) non vengono tradotti; le categorie di sistema e i traguardi sì, tramite chiavi stabili.
