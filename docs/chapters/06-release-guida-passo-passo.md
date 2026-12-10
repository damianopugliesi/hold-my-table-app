# Guida passo passo: pubblicare HoldMyTable (backend, app e pagina di prenotazione)

Per il titolare. Scritta il 2026-12-10 per il go-live di sabato 2026-12-12.
Il piano tecnico, con il perché di ogni scelta, è in `06-release-go-live-plan.md`.
Questa guida dice solo **cosa fare, in che ordine, con quali comandi**.

## Come leggerla

- 🌐 = nel browser (Cloudflare, Sentry, registrar, app)
- 💻 = nel Terminale del **Mac**
- 🖥️ = nel terminale del **VPS** (`ssh root@109.199.127.109 `)
- `109.199.127.109 ` va sostituito con l'indirizzo IP del server. Tutto ciò che è tra `< >` va sostituito.
- Spunta ogni casella quando hai finito. Se un controllo ✅ non dà il risultato atteso, **fermati** e guarda
  "Se qualcosa va storto" in fondo.
- I comandi 💻 con `read` (D3, D5) vanno incollati in **bash**: nel Terminale scrivi `bash`, Invio, incolla il
  comando, poi `exit`. Il Terminale del Mac usa zsh, dove `read -p` fa un'altra cosa.
- I segreti (password, chiavi) non vanno mai incollati in chat, in un file del repository o in un'e-mail.
  Restano nella cartella `~/hmt-prod` del Mac e in `/opt/holdmytable` del VPS.

Tutti i comandi sono stati provati il 2026-12-10 in una prova generale sul Mac, con la stessa struttura del VPS:
generazione dei segreti, avvio di database e backend con il profilo di produzione, Caddy con app, API e pagina di
prenotazione, registrazione e verifica dell'e-mail, login, e-mail del ristorante (D3), chiave per TwoTaste (D5),
backup. Non si possono provare in anticipo i DNS, i certificati HTTPS, Turnstile vero e l'SMTP vero: per questo ci
sono i controlli ✅.

Tempo totale: circa 3 ore, divise così:

| Quando | Parte | Tempo |
|---|---|---|
| Oggi (giovedì) | A: account e DNS (i DNS hanno bisogno di qualche ora per propagarsi) | 1 ora |
| Venerdì mattina | B: segreti e build sul Mac; C: VPS | 1 ora e 15 |
| Venerdì pomeriggio | D: prima configurazione e prova; F: backup | 45 minuti |
| Sabato entro le 17 | E: collegamento con TwoTaste (con l'agente di TwoTaste) | 15 minuti |

---

## Parte A: account e DNS (🌐, oggi)

### A1. DNS

Dove gestisci il dominio `devarchitect.it` (il pannello del registrar), aggiungi due record:

| Nome | Tipo | Valore |
|---|---|---|
| `holdmytable` | A | `109.199.127.109 ` |
| `book.holdmytable` | A | `109.199.127.109 ` |

Se il VPS ha anche un indirizzo IPv6, aggiungi gli stessi due nomi con tipo `AAAA`.

✅ Dopo qualche minuto (a volte un'ora), dal Mac 💻:

```bash
dig +short holdmytable.devarchitect.it; dig +short book.holdmytable.devarchitect.it
```

Atteso: due volte l'IP del VPS.

- [ ] A1 fatto

### A2. Cloudflare Turnstile (il captcha della pagina di prenotazione)

Turnstile è il "non sono un robot" di Cloudflare, gratuito e quasi sempre invisibile. **Il dominio non deve stare su
Cloudflare**: serve solo un account.

1. Vai su `https://dash.cloudflare.com/sign-up` e crea un account (o entra se ce l'hai).
2. Nel menu a sinistra cerca **Turnstile** (può essere sotto "Application security" o "Protect & Connect").
3. Premi **Add widget** (o "Add site").
4. Compila:
   - **Widget name**: `HoldMyTable book`
   - **Hostname**: aggiungi `book.holdmytable.devarchitect.it`
   - **Widget mode**: **Managed**
   - pre-clearance: **No**
5. Premi **Create**. Compaiono due chiavi:
   - **Site Key** (pubblica, inizia di solito con `0x4…`): la userai nella build della pagina (B4);
   - **Secret Key** (segreta): la userai nel backend (B2).

Puoi tornare a leggerle quando vuoi, nella stessa pagina, su "Manage" o "Settings" del widget.

- [ ] A2 fatto

### A3. Sentry (gli errori della pagina di prenotazione)

La pagina di prenotazione in produzione **rifiuta di compilarsi** senza un DSN Sentry. Il piano gratuito basta.

1. `https://sentry.io/signup/`, crea un account e un'organizzazione.
2. **Create Project** → piattaforma **Browser JavaScript** (o **Astro**) → nome `hmt-booking-page` → Create.
3. Copia il **DSN**: un indirizzo `https://…@….ingest….sentry.io/…`. Se non lo vedi subito: Settings → Projects →
   `hmt-booking-page` → **Client Keys (DSN)**.

Il DSN non è segreto (finisce nella pagina), ma tienilo comunque in `~/hmt-prod` per comodità.

- [ ] A3 fatto

### A4. SMTP: chi spedisce le e-mail

Senza SMTP non arrivano né l'e-mail di verifica della registrazione né quelle ai clienti.

**Strada consigliata, se non hai già un servizio**: Brevo (gratis fino a 300 e-mail al giorno).

1. `https://www.brevo.com` → crea un account.
2. **Senders, Domains & Dedicated IPs** → **Domains** → aggiungi `devarchitect.it` → Brevo mostra 3-4 record DNS
   (un `TXT` per il codice Brevo, uno per **DKIM**, uno per **DMARC**, e indica come includere Brevo nell'**SPF**).
   Aggiungili nel pannello DNS del dominio, come in A1, poi premi "Verify"/"Authenticate".
   - **Attenzione all'SPF**: se il dominio ha già un record `TXT` che inizia con `v=spf1`, **non** aggiungerne un
     secondo: aggiungi `include:spf.brevo.com` dentro quello esistente, prima di `~all` o `-all`.
3. **Senders** → aggiungi il mittente `no-reply@devarchitect.it`, nome `HoldMyTable`.
4. **SMTP & API** → scheda **SMTP** → **Generate a new SMTP key**. Ti servono:
   - server `smtp-relay.brevo.com`, porta `587`;
   - **login** (un indirizzo tipo `xxxx@smtp-brevo.com`);
   - la **SMTP key** appena generata (è la password).

Se `devarchitect.it` ha già una casella e-mail presso un provider (Aruba, Google, …) puoi usare il suo SMTP invece di
Brevo: servono gli stessi quattro dati (server, porta 587, utente, password).

- [ ] A4 fatto

### A5. Privacy

La pagina di prenotazione mostra un link all'informativa privacy accanto alla casella da spuntare. Per ora usa quella
di TwoTaste: `https://www.twotaste.it/privacy-policy/` (capitolo 5 di TwoTaste). Va bene anche un altro indirizzo,
purché la pagina esista sabato.

- [ ] A5 deciso: `______________________`

### A6. Token GitHub per scaricare l'immagine del backend

1. GitHub → foto profilo → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)**
   → **Generate new token (classic)**.
2. Nome `vps-ghcr-pull`, scadenza 90 giorni, spunta **solo** `read:packages`. Genera e copia il token.
3. Non salvarlo: lo incollerai una sola volta sul VPS (C4).

- [ ] A6 fatto

---

## Parte B: segreti e build sul Mac (💻, venerdì mattina)

### B1. Genera i segreti

Copia e incolla tutto il blocco nel Terminale. Crea la cartella `~/hmt-prod`, leggibile solo da te, con:
le chiavi per i login (JWT), la chiave dei link di gestione, la chiave della pagina di prenotazione (`pf_live_`) e
la password del database.

```bash
( set -e; umask 077; mkdir -p ~/hmt-prod && cd ~/hmt-prod
openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt -out jwt-private.pem
openssl ec -in jwt-private.pem -pubout -out jwt-public.pem 2>/dev/null
PF_KEY="pf_live_$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')"; printf '%s\n' "$PF_KEY" > pf-key.txt
PG_PASS="$(openssl rand -hex 24)"; echo "POSTGRES_PASSWORD=$PG_PASS" > postgres.env
cat > backend.env <<EOF
JWT_ACTIVE_KEY_ID=prod-$(date +%Y%m%d)
JWT_ACTIVE_PRIVATE_KEY=$(grep -v -- '-----' jwt-private.pem | tr -d '\n')
JWT_ACTIVE_PUBLIC_KEY=$(grep -v -- '-----' jwt-public.pem | tr -d '\n')
MANAGE_TOKEN_KEY=$(openssl rand -base64 32)
PLATFORM_KEY_SHA256=$(printf %s "$PF_KEY" | shasum -a 256 | cut -d' ' -f1)
DB_URL=jdbc:postgresql://hmt-postgres:5432/reservations
DB_USER=reservations
DB_PASSWORD=$PG_PASS
CORS_ALLOWED_ORIGINS=https://holdmytable.devarchitect.it
MANAGER_APP_BASE_URL=https://holdmytable.devarchitect.it
HOSTED_PAGE_ORIGIN=https://book.holdmytable.devarchitect.it
MANAGE_BASE_URL=https://book.holdmytable.devarchitect.it
STORAGE_TYPE=local
STORAGE_PUBLIC_BASE_URL=https://holdmytable.devarchitect.it/files
SENTRY_ENVIRONMENT=production
MAIL_SMTP_AUTH=true
MAIL_SMTP_STARTTLS=true
MAIL_PORT=587
MAIL_HOST=DA_COMPILARE
MAIL_USERNAME=DA_COMPILARE
MAIL_PASSWORD=DA_COMPILARE
MAIL_FROM_ADDRESS=DA_COMPILARE
TURNSTILE_SECRET=DA_COMPILARE
PRIVACY_POLICY_URL=DA_COMPILARE
EOF
ls -l ~/hmt-prod )
```

✅ Atteso: 5 file (`backend.env`, `jwt-private.pem`, `jwt-public.pem`, `pf-key.txt`, `postgres.env`), tutti
`-rw-------`.

**Non rilanciare B1 dopo che il backend è partito**: genererebbe chiavi nuove (i login e i link nelle e-mail già
spedite smetterebbero di funzionare, e la password del database non corrisponderebbe più).

- [ ] B1 fatto

### B2. Completa `backend.env`

```bash
nano ~/hmt-prod/backend.env
```

Sostituisci i sei `DA_COMPILARE` in fondo:

| Riga | Valore |
|---|---|
| `MAIL_HOST` | `smtp-relay.brevo.com` (o il server del tuo provider) |
| `MAIL_USERNAME` | il login SMTP (A4) |
| `MAIL_PASSWORD` | la SMTP key (A4) |
| `MAIL_FROM_ADDRESS` | `no-reply@devarchitect.it` (il mittente verificato in A4) |
| `TURNSTILE_SECRET` | la **Secret Key** di Turnstile (A2) |
| `PRIVACY_POLICY_URL` | l'indirizzo deciso in A5 |

Niente spazi attorno a `=` e niente virgolette. Salva con `ctrl+O`, Invio, esci con `ctrl+X`.

✅ Controllo (deve stampare `OK`):

```bash
grep -q DA_COMPILARE ~/hmt-prod/backend.env && echo "MANCA ANCORA QUALCOSA" || echo OK
```

- [ ] B2 fatto

### B3. Build dell'app (sito `holdmytable.devarchitect.it`)

Viene compilata da una copia pulita di `main`, in una cartella temporanea, senza toccare la tua cartella di lavoro.

```bash
cd ~/Documents/DevArchitect/Projects/HoldMyTable/hold-my-table-app && git fetch -q origin \
  && rm -rf /tmp/hmt-app-build && git worktree add --detach /tmp/hmt-app-build 105b7132f6e08f379e7ae9956ba837948016838b \
  && cd /tmp/hmt-app-build && npm ci && npx expo export --platform web --output-dir ~/hmt-prod/app-dist \
  && cd - && git worktree remove --force /tmp/hmt-app-build && ls ~/hmt-prod/app-dist
```

✅ Atteso alla fine: `_expo`, `index.html` e altri file. Non serve nessuna variabile: in produzione l'app chiama le API
sullo stesso indirizzo da cui è servita.

- [ ] B3 fatto

### B4. Build della pagina di prenotazione (sito `book.holdmytable.devarchitect.it`)

Metti la Site Key di Turnstile (A2) e il DSN Sentry (A3) al posto dei segnaposto, poi incolla:

```bash
cd ~/Documents/DevArchitect/Projects/HoldMyTable/hold-my-table-reservation-page && git fetch -q origin \
  && rm -rf /tmp/hmt-book-build && git worktree add --detach /tmp/hmt-book-build 6b29b3b83e6b92d1c36ccb85211c3a636094cc9c \
  && cd /tmp/hmt-book-build && pnpm install --frozen-lockfile \
  && PUBLIC_ENV=production \
     PUBLIC_API_BASE_URL=https://holdmytable.devarchitect.it \
     PUBLIC_PLATFORM_KEY="$(cat ~/hmt-prod/pf-key.txt)" \
     PUBLIC_TURNSTILE_SITE_KEY='<SITE_KEY_TURNSTILE>' \
     PUBLIC_SENTRY_DSN='<DSN_SENTRY>' \
     PUBLIC_LOGO_ORIGIN=https://holdmytable.devarchitect.it \
     pnpm build \
  && rm -rf ~/hmt-prod/book-dist && cp -R dist ~/hmt-prod/book-dist \
  && cd - && git worktree remove --force /tmp/hmt-book-build && ls ~/hmt-prod/book-dist
```

✅ Atteso: nessun errore e un elenco con `_headers`, `book`, `manage`, `index.html`, `widget.js`…
Se la build si ferma con un messaggio su una variabile `PUBLIC_…`, quel valore manca o non è valido: correggilo e
rilancia.

Poi prepara il file della CSP (le "regole di sicurezza" della pagina, diverse a ogni build):

```bash
grep -m1 'Content-Security-Policy:' ~/hmt-prod/book-dist/_headers | sed -E 's/^ *Content-Security-Policy: (.*)$/header Content-Security-Policy "\1"/' > ~/hmt-prod/book-csp.caddy && head -c 120 ~/hmt-prod/book-csp.caddy; echo
```

✅ Atteso: una riga che inizia con `header Content-Security-Policy "default-src 'self'; …` e contiene
`https://holdmytable.devarchitect.it`.

- [ ] B4 fatto

### B5. File di configurazione dal repository del backend

```bash
cd ~/Documents/DevArchitect/Projects/HoldMyTable/hold-my-table-backend && git fetch -q origin \
  && git show origin/docs/vps-release-runbook:docs/deploy.md > ~/hmt-prod/deploy.md && echo OK
```

Se dice che il branch non esiste, chiedi al lead di pushare `docs/vps-release-runbook` (o, se è già stato fatto il
merge, sostituisci `origin/docs/vps-release-runbook` con `origin/main`). I file che servono (`docker-compose.yml`,
`holdmytable.caddy`, `book-site.caddy`) sono anche qui sotto, nella Parte C, già pronti da incollare.

- [ ] B5 fatto

---

## Parte C: il VPS (🖥️ e 💻, venerdì mattina)

### C1. Cartelle sul VPS 🖥️

```bash
ssh root@109.199.127.109 
```

Poi, sul VPS:

```bash
mkdir -p /opt/holdmytable/backups /srv/holdmytable/app/releases /srv/holdmytable/book/releases && chmod 700 /opt/holdmytable && docker network ls | grep -w edge
```

✅ Atteso: una riga con `edge` (la rete di Caddy che già esiste per TwoTaste).

- [ ] C1 fatto

### C2. Carica i file dal Mac 💻

In una **seconda** finestra del Terminale, sul Mac:

```bash
cd ~/hmt-prod && scp backend.env postgres.env root@109.199.127.109:/opt/holdmytable/ \
  && rsync -a --delete app-dist/ root@109.199.127.109:/srv/holdmytable/app/releases/105b713/ \
  && rsync -a --delete book-dist/ root@109.199.127.109:/srv/holdmytable/book/releases/6b29b3b/ \
  && scp book-csp.caddy root@109.199.127.109:/opt/caddy/sites/ && echo CARICATO
```

Torna nella finestra del VPS 🖥️:

```bash
chmod 600 /opt/holdmytable/*.env \
  && ln -sfn /srv/holdmytable/app/releases/105b713 /srv/holdmytable/app/current \
  && ln -sfn /srv/holdmytable/book/releases/6b29b3b /srv/holdmytable/book/current \
  && ls -l /opt/holdmytable /srv/holdmytable/*/current
```

✅ Atteso: i due `.env` con `-rw-------` e due `current -> …/releases/…`.

- [ ] C2 fatto

### C3. Il file `docker-compose.yml` del backend 🖥️

```bash
nano /opt/holdmytable/docker-compose.yml
```

Incolla questo, salva (`ctrl+O`, Invio) ed esci (`ctrl+X`):

```yaml
services:
  hmt-postgres:
    image: postgres:16
    restart: unless-stopped
    env_file: postgres.env
    environment:
      POSTGRES_DB: reservations
      POSTGRES_USER: reservations
    volumes:
      - hmt-pgdata:/var/lib/postgresql/data
    networks: [hmt]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U reservations -d reservations"]
      interval: 10s
      retries: 10

  hmt-backend:
    image: ghcr.io/damianopugliesi/hold-my-table-backend:${HMT_SHA:?set HMT_SHA}
    restart: unless-stopped
    env_file: backend.env
    depends_on:
      hmt-postgres:
        condition: service_healthy
    volumes:
      - hmt-storage:/data/storage
    networks: [hmt, edge]
    stop_grace_period: 40s
    mem_limit: 1g

volumes:
  hmt-pgdata:
  hmt-storage:

networks:
  hmt:
  edge:
    external: true
```

Nessuna riga `ports:`: il backend e il database **non** devono essere raggiungibili da internet, solo da Caddy.

- [ ] C3 fatto

### C4. Avvia database e backend 🖥️

Login a GitHub Container Registry (una volta sola). Come password incolla il token di A6; non si vede mentre lo
incolli, è normale:

```bash
docker login ghcr.io -u damianopugliesi
```

Poi avvia:

```bash
cd /opt/holdmytable && export HMT_SHA=9c35105050f41b59efd4edc55802cbdb78bb100c \
  && docker compose pull && docker compose up -d \
  && echo "$(date -u +%F) $HMT_SHA" >> DEPLOYED && sleep 45 && docker compose ps
```

✅ Atteso: `hmt-postgres` "healthy" e `hmt-backend` "Up".

Controllo che il backend sia pronto (usa Caddy, che è sulla stessa rete):

```bash
docker compose -f /opt/caddy/docker-compose.yml exec caddy wget -qO- http://hmt-backend:8081/actuator/health/readiness; echo
```

✅ Atteso: `{"status":"UP"}`. Se non risponde, aspetta un altro minuto e riprova; se ancora no, guarda i log:

```bash
cd /opt/holdmytable && docker compose logs --tail 80 hmt-backend
```

e cerca la prima riga con `ERROR` o `APPLICATION FAILED TO START` (vedi "Se qualcosa va storto").

**Ogni volta** che lanci comandi `docker compose` in `/opt/holdmytable` in una nuova sessione, prima esegui
`export HMT_SHA=9c35105050f41b59efd4edc55802cbdb78bb100c` (altrimenti compose risponde "set HMT_SHA").

- [ ] C4 fatto

### C5. Caddy 🖥️

**1. Dai a Caddy la cartella dei siti.** Apri il compose di Caddy:

```bash
nano /opt/caddy/docker-compose.yml
```

Sotto il servizio `caddy`, in `volumes:`, accanto a `- /srv/twotaste:/srv/twotaste:ro`, aggiungi la riga:

```yaml
      - /srv/holdmytable:/srv/holdmytable:ro
```

(stessa indentazione delle righe vicine). Salva ed esci.

**2. Il blocco dell'app e delle API:**

```bash
nano /opt/caddy/sites/holdmytable.caddy
```

Incolla:

```caddy
holdmytable.devarchitect.it {
	encode zstd gzip
	handle /api/* {
		reverse_proxy hmt-backend:8080
	}
	handle /files/* {
		reverse_proxy hmt-backend:8080
	}
	handle {
		root * /srv/holdmytable/app/current
		try_files {path} /index.html
		file_server
	}
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options nosniff
		Referrer-Policy strict-origin-when-cross-origin
		-Server
	}
}

book.holdmytable.devarchitect.it {
	import book_site /srv/holdmytable/book/current
}
```

**3. Le regole della pagina di prenotazione** (provate in un container il 2026-12-10):

```bash
nano /opt/caddy/sites/book-site.caddy
```

Incolla:

```caddy
(book_site) {
	encode zstd gzip
	root * {args[0]}
	import /etc/caddy/sites/book-csp.caddy
	header {
		Strict-Transport-Security "max-age=63072000; includeSubDomains"
		X-Content-Type-Options nosniff
		X-Frame-Options DENY
		?Referrer-Policy strict-origin-when-cross-origin
		Permissions-Policy "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()"
		?Cache-Control no-cache
		-Server
	}
	@immutable path /_astro/* /widget/*
	header @immutable Cache-Control "public, max-age=31536000, immutable"
	@week path /fonts/* /icons.svg
	header @week Cache-Control "public, max-age=604800"
	@short path /widget.js /widget/v1.js /widget/v1-app.js
	header @short Cache-Control "public, max-age=300"
	@cors path /fonts/* /widget.js /widget/*
	header @cors Access-Control-Allow-Origin *
	@private path /r/* /manage/*
	header @private {
		Referrer-Policy no-referrer
		X-Robots-Tag "noindex, nofollow"
		Cache-Control no-store
	}
	@dev path /dev/*
	header @dev X-Robots-Tag "noindex, nofollow"

	@manage {
		not file
		path_regexp ^/r/[^/]+/?$
	}
	rewrite @manage /manage/
	@en {
		not file {path} {path}/index.html
		path_regexp ^/en/[^/]+/?$
	}
	rewrite @en /en/book/
	@slug {
		not file {path} {path}/index.html
		path_regexp ^/[^/]+/?$
	}
	rewrite @slug /book/
	file_server
	handle_errors {
		rewrite * /404.html
		file_server
	}
}
```

**4. Aggiungi gli import al Caddyfile principale**, sempre con `nano` (**non** con `sed -i`: il container non
vedrebbe la modifica):

```bash
nano /opt/caddy/Caddyfile
```

In fondo, dopo `import sites/twotaste.caddy`, aggiungi **in quest'ordine**:

```caddy
import sites/book-site.caddy
import sites/holdmytable.caddy
```

**5. Controlla e applica:**

```bash
cd /opt/caddy && docker compose run --rm caddy caddy validate --config /etc/caddy/Caddyfile && docker compose up -d && sleep 20 && docker compose logs --tail 30 caddy | grep -iE "certificate obtained|error" 
```

✅ Atteso: `Valid configuration`, poi righe "certificate obtained successfully" per i due nomi (i certificati HTTPS
arrivano da soli in pochi secondi, se i DNS di A1 sono a posto). `docker compose up -d` ricrea Caddy per montare la
nuova cartella: TwoTaste resta giù solo un paio di secondi.

- [ ] C5 fatto

### C6. Controlli da internet 💻

Dal Mac:

```bash
for u in https://holdmytable.devarchitect.it/ https://holdmytable.devarchitect.it/api/v1/public/restaurants/x https://book.holdmytable.devarchitect.it/ https://book.holdmytable.devarchitect.it/r/prova; do printf '%-62s %s\n' "$u" "$(curl -s -o /dev/null -w '%{http_code}' "$u")"; done
```

✅ Atteso:

| Indirizzo | Codice | Perché |
|---|---|---|
| `holdmytable…/` | 200 | l'app |
| `…/api/v1/public/restaurants/x` | 401 | le API rispondono e chiedono la chiave |
| `book…/` | 200 | la pagina di prenotazione |
| `book…/r/prova` | 200 | la pagina "gestisci prenotazione" (dirà che il link non è valido: giusto) |

E lo stato interno del backend non deve essere visibile da internet (deve stampare `0`):

```bash
curl -s https://holdmytable.devarchitect.it/actuator/health | grep -c '"status"'
```

(Quell'indirizzo mostra la pagina dell'app, non lo stato del backend: è giusto così.)

- [ ] C6 fatto

---

## Parte D: account, ristorante e prova (🌐, venerdì pomeriggio)

### D1. Registrazione

1. Apri `https://holdmytable.devarchitect.it` e registrati con l'e-mail del titolare.
2. Arriva l'e-mail di verifica. Controlla **anche lo spam**. Se è finita nello spam, l'SPF/DKIM di A4 non è ancora
   attivo: segnalalo.
3. Apri il link, entra nell'app.
4. Ricarica la pagina: devi restare dentro. Esci: devi tornare al login. Prova anche da Safari sull'iPhone.

- [ ] D1 fatto

### D2. Dati del locale e pubblicazione

Nell'app:
1. **Locale**: nome, telefono, indirizzo, città, CAP. Salva.
2. **Sale e tavoli**: le aree, i tavoli e il **Bancone** (posti e massimo per prenotazione).
3. **Turni**: la cena (ROLLING) e l'**Omakase** (FIXED, con gli orari dei giri).
4. **Regole**: modalità di conferma (manuale).
5. **Pubblica** il ristorante e scrivi lo **slug** (il nome nell'indirizzo, es. `two-taste`): `______________`

- [ ] D2 fatto

### D3. E-mail del ristorante (per ricevere gli avvisi "Nuova richiesta da confermare")

L'app non ha ancora il campo, quindi si imposta una volta con questo comando, **dopo** D2. 💻 Ti chiede l'e-mail e la
password del titolare (la password non si vede mentre la scrivi) e l'indirizzo che deve ricevere gli avvisi:

```bash
API=https://holdmytable.devarchitect.it/api/v1; read -rp "E-mail titolare: " E; read -rsp "Password: " P; echo; read -rp "E-mail del ristorante per gli avvisi: " R; TOK=$(jq -nc --arg e "$E" --arg p "$P" '{email:$e,password:$p}' | curl -s -X POST "$API/manager/auth/login" -H 'Content-Type: application/json' --data @- | jq -r .accessToken); unset P; curl -s "$API/manager/restaurant" -H "Authorization: Bearer $TOK" | jq -c --arg r "$R" '{name,slug,timezone,phone,email:$r,addressLine,city,postalCode,countryCode,defaultLocale,supportedLocales,version}' | curl -s -X PUT "$API/manager/restaurant" -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json' --data @- | jq '{email, code, errors}'; unset TOK
```

✅ Atteso: `"email": "<l'indirizzo>"` e `code`/`errors` a `null`. I salvataggi successivi di "Locale" dall'app
mantengono l'indirizzo.

- [ ] D3 fatto

### D4. Prova completa

1. Da un telefono, apri `https://book.holdmytable.devarchitect.it/<slug>` e prenota con la **tua** e-mail personale.
   - Il controllo Turnstile deve passare (di solito non chiede niente).
   - La console del browser non deve mostrare errori di "Content Security Policy" (dal Mac: tasto destro →
     Ispeziona → Console).
2. Arrivano:
   - a te (cliente): "Richiesta di prenotazione ricevuta";
   - all'indirizzo del ristorante: "Nuova richiesta da confermare".
3. Nell'app la richiesta compare in **Oggi** / **Calendario**. Confermala con "Avvisa l'ospite" acceso.
4. Arriva "Prenotazione confermata", con l'allegato calendario.
5. Apri il link "Gestisci la prenotazione" della prima e-mail: si apre `book…/r/…` e mostra la prenotazione.
   Cancellala da lì.
6. Nell'app, una prenotazione telefonica sul Bancone; poi cancellala con "Avvisa l'ospite" spento.

✅ Indirizzo IP reale (serve per i limiti anti-abuso), sul VPS 🖥️:

```bash
cd /opt/holdmytable && export HMT_SHA=9c35105050f41b59efd4edc55802cbdb78bb100c && docker compose exec hmt-postgres psql -U reservations -d reservations -c "SELECT host(ip) FROM auth.refresh_token ORDER BY created_at DESC LIMIT 1;"
```

Atteso: il tuo IP pubblico (lo vedi su `https://ifconfig.me`), **non** un `172.x.x.x`. Se vedi `172.…`, segnalalo:
è una correzione di configurazione, non blocca il lancio.

- [ ] D4 fatto

### D5. Chiave segreta per il sito TwoTaste 💻

```bash
API=https://holdmytable.devarchitect.it/api/v1; read -rp "E-mail: " E; read -rsp "Password: " P; echo; TOK=$(jq -nc --arg e "$E" --arg p "$P" '{email:$e,password:$p}' | curl -s -X POST "$API/manager/auth/login" -H 'Content-Type: application/json' --data @- | jq -r .accessToken); unset P; curl -s -X POST "$API/manager/api-keys" -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json' -d '{"name":"two-taste","kind":"SECRET"}' | jq '{prefix, key}'; unset TOK
```

✅ Stampa una chiave `sk_live_…`. **Viene mostrata una volta sola**: copiala subito nel file di E1 (sul VPS), non in
chat né in un file sul Mac.

- [ ] D5 fatto

---

## Parte E: collegare TwoTaste (sabato, prima delle 17)

Questa parte dipende dal capitolo 4 di TwoTaste (il form di prenotazione), che i suoi agenti stanno completando
(task 4-04, 4-05, 4-06), e dal capitolo 6 (lancio delle 17:00). I passi precisi sono nel `docs/ops.md` di TwoTaste,
sezione "Booking proxy". In breve, sul VPS 🖥️:

1. Le tre variabili per Caddy, in un file leggibile solo da root:
   ```bash
   nano /opt/caddy/hmt-proxy.env && chmod 600 /opt/caddy/hmt-proxy.env
   ```
   con dentro:
   ```
   HMT_API_HOSTPORT=holdmytable.devarchitect.it:443
   HMT_SLUG=<slug di D2>
   HMT_API_KEY=<la chiave sk_live_ di D5>
   ```
2. In `/opt/caddy/docker-compose.yml`, sotto il servizio `caddy`, aggiungi `env_file: hmt-proxy.env` (stessa
   indentazione di `volumes:`), poi:
   ```bash
   cd /opt/caddy && docker compose up -d
   ```
3. La pubblicazione del sito TwoTaste con il form avviene con `/release` nel progetto TwoTaste.

✅ Una prenotazione di prova dal form di `www.twotaste.it` arriva nell'app, e partono le stesse e-mail di D4.

- [ ] E fatto

---

## Parte F: backup notturno (🖥️, 5 minuti)

```bash
crontab -e
```

Aggiungi in fondo questa riga (una sola riga), salva ed esci:

```
0 3 * * * cd /opt/holdmytable && HMT_SHA=$(tail -1 DEPLOYED | cut -d' ' -f2) docker compose exec -T hmt-postgres pg_dump -U reservations -Fc reservations > backups/hmt-$(date +\%F).dump && find backups -name 'hmt-*.dump' -mtime +14 -delete
```

✅ Prova subito a mano:

```bash
cd /opt/holdmytable && HMT_SHA=$(tail -1 DEPLOYED | cut -d' ' -f2) docker compose exec -T hmt-postgres pg_dump -U reservations -Fc reservations > backups/prova.dump && ls -lh backups
```

Atteso: un file `prova.dump` di qualche decina di KB. Ogni tanto copia la cartella `backups` sul Mac:
`scp -r root@109.199.127.109 :/opt/holdmytable/backups ~/hmt-prod/`.

- [ ] F fatto

---

## Se qualcosa va storto

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| `dig` non dà l'IP | DNS non ancora propagati | aspetta; ricontrolla i record di A1 |
| `pnpm build` si ferma su `PUBLIC_…` | valore mancante o chiave di test | ricontrolla Site Key (A2) e DSN (A3) |
| `docker compose pull`: `denied` / `unauthorized` | login GHCR non fatto o token senza `read:packages` | rifai C4 (login) con un token nuovo di A6 |
| log backend: `JWT active key missing` / `invalid EC` | `backend.env` rovinato (righe spezzate) | ricopia `backend.env` dal Mac (C2) e `docker compose up -d` |
| log backend: `hosted-page-origin is not a valid origin` | `HOSTED_PAGE_ORIGIN` scritto male (deve essere `https://…`, senza `/` finale) | correggi `backend.env` sul Mac, ricopia (C2), `docker compose up -d` |
| log backend: `Turnstile` / `TURNSTILE_SECRET` | segreto mancante | B2, ricopia, `docker compose up -d` |
| log backend: `password authentication failed` | `DB_PASSWORD` diverso da `POSTGRES_PASSWORD` | sono generati insieme in B1: non modificarli a mano. Se il database è nuovo e vuoto: `docker compose down -v` (**cancella i dati**) e `up -d` |
| Caddy: nessun "certificate obtained" | DNS non puntano al VPS o porte 80/443 chiuse | controlla A1 e il firewall |
| `…/api/…` dà `502` | backend non partito | C4: log del backend |
| l'app si apre ma il login fallisce in rete | CORS o indirizzo sbagliato in `backend.env` | `CORS_ALLOWED_ORIGINS` e `MANAGER_APP_BASE_URL` devono essere `https://holdmytable.devarchitect.it` |
| la pagina `book…/<slug>` dice "non trovato" | ristorante non pubblicato o slug errato | D2 punto 5 |
| la pagina `book…` mostra errori "Content Security Policy" | `book-csp.caddy` di una build diversa | rifai l'ultimo comando di B4, ricopia (C2) e `docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile` in `/opt/caddy` |
| le e-mail non arrivano | dati SMTP o mittente non verificato | log backend: cerca `Mail`; controlla A4 |
| le e-mail finiscono nello spam | SPF/DKIM/DMARC non attivi | verifica il dominio in Brevo (A4) |
| il ristorante non riceve "Nuova richiesta" | e-mail del ristorante non impostata | D3 |

In caso di dubbio, incolla al lead le righe di log **senza** password, chiavi o token.

### Tornare indietro

- **App o pagina di prenotazione**: punta `current` alla release precedente e ricarica Caddy.
- **Backend**: `export HMT_SHA=<sha precedente>` (l'elenco è in `/opt/holdmytable/DEPLOYED`) e
  `docker compose up -d`. Al primo rilascio non c'è una versione precedente: se il backend non parte, si corregge
  `backend.env` (tabella sopra).

---

## Lavoro degli agenti, per progetto

Da far partire nei rispettivi progetti. Per sabato è necessario solo TwoTaste.

| Progetto | Cosa | Quando | Come |
|---|---|---|---|
| **twotaste-webiste** | finire il capitolo 4 (task 4-04 form e disponibilità, 4-05 invio ed errori, 4-06 budget/a11y) e il capitolo 6 (lancio alle 17:00) | **entro venerdì** | sessione nel progetto TwoTaste: "continua il capitolo 4", poi `/release` |
| twotaste-webiste | capitolo 5 (pagine legali): la privacy usata in A5 deve esistere | entro sabato | come sopra |
| hold-my-table-backend | merge della documentazione `docs/vps-release-runbook` | quando vuoi | PR da aprire (chiedilo al lead) |
| hold-my-table-app | merge di `docs/go-live-plan` (piano e questa guida) | quando vuoi | PR da aprire (chiedilo al lead) |
| hold-my-table-app | campo "e-mail del ristorante" nella schermata Locale (sostituisce D3) | dopo il lancio | `/plan-chapter` nell'app: test-engineer → frontend-dev → reviewer |
| hold-my-table-app | schermata "Widget e sito" per creare e revocare le chiavi (sostituisce D5) | dopo il lancio | `/plan-chapter` nell'app |
| hold-my-table-backend | grafica delle e-mail (logo, "Bancone omakase" nel testo) | dopo il lancio | `brainstorming` nel backend, poi `/plan-chapter` |
| hold-my-table-backend | BD-14: eliminare un tavolo con storico dà un errore generico | dopo il lancio | dentro un capitolo backend |
| hold-my-table-backend | deploy automatico del backend (oggi è a mano, C4) | dopo il lancio | agente devops del backend |
