# Εγκατάσταση GeniusNet Portal σε Ubuntu 22.04 / 24.04 με Docker — βήμα βήμα

**Έκδοση 2 — 6 Δεκεμβρίου 2026.** Περιλαμβάνει Google/Microsoft login, δύο καθολικούς διαχειριστές, WatchGuard Cloud ανά εταιρεία, συσκευές και δημόσιες IP, καθώς και προαιρετική σύνδεση MCP agents.

Κάνε τα βήματα **με τη σειρά**. Μετά από κάθε κρίσιμο βήμα υπάρχει **Έλεγχος** — μην προχωράς αν αποτύχει. Όλες οι εντολές τρέχουν ως `root` ή μετά από `sudo -i`.

> **Ασφάλεια:** μην γράψεις Access ID password, API Key, OAuth secrets ή session tokens σε chat, screenshots, Git ή logs. Τα στοιχεία WatchGuard μπαίνουν μόνο στη φόρμα του portal. Τα αρχεία `.env` δεν ανεβαίνουν ποτέ στο GitHub.

```text
Internet ──443──> nginx (container)
                   ├── geniusnetsoc.gr      -> portal (container)
                   └── api.geniusnetsoc.gr  -> backend :8000
                                                ├── βάση και login
                                                ├── functions, συμπ. WatchGuard
                                                └── storage

Backend ──έξοδος HTTPS 443──> api.deu.cloud.watchguard.com
                              (OAuth token + WatchGuard REST API)
```

| Φάκελος στο VM | Τι περιέχει | Αρχείο ρυθμίσεων |
|---|---|---|
| `/opt/stack/supabase` | backend | `/opt/stack/supabase/.env` |
| `/opt/portal` | κώδικας portal, nginx και scripts | `/opt/portal/.env` |
| `/opt/data` | προσωρινά CSV δεδομένων | — |
| `/opt/backups` | backups βάσης και ρυθμίσεων | — |

---

## Σύνοψη σειράς

| # | Τι | Script / εντολή |
|---|---|---|
| 0 | DNS και VM | — |
| 1 | Πακέτα και Docker | `apt-get …` |
| 2 | Firewall | `ufw …` |
| 3 | Ανέβασμα αρχείων backend και portal | `git clone` ή `scp` |
| 4 | Δημιουργία `.env` | `bash scripts/setup-self-host.sh prepare` |
| 5 | Google, Microsoft και SMTP | `nano` |
| 6 | Έλεγχος ρυθμίσεων | `bash scripts/setup-self-host.sh doctor` |
| 7 | Εκκίνηση backend και functions | `bash scripts/setup-self-host.sh backend` |
| 8 | Migrations βάσης | `bash scripts/setup-self-host.sh migrate` |
| 9 | Εισαγωγή εγκεκριμένων CSV | `scp` και `psql \copy` |
| 10 | Portal και HTTPS | `bash scripts/setup-self-host.sh https` |
| 11 | Τελικός τεχνικός έλεγχος | `bash scripts/setup-self-host.sh check` και `doctor` |
| 12 | Καθολικοί διαχειριστές | SQL |
| 13 | WatchGuard και συσκευές/IP ανά εταιρεία | φόρμα στο Admin |
| 14 | MCP agents — προαιρετικό | `mcp-stage`, χειροκίνητος έλεγχος router, `mcp-check` |
| 15 | Backup | `pg_dump` και ασφαλής φύλαξη `.env` |

---

## Βήμα 0 — Προαπαιτούμενα

- VM με Ubuntu 22.04 ή 24.04, προτεινόμενα **4 vCPU, 8 GB RAM, 60 GB δίσκο** και δημόσια IP.
- Στο DNS φτιάξε **3 A records** προς την IP του VM:
  - `geniusnetsoc.gr`
  - `www.geniusnetsoc.gr`
  - `api.geniusnetsoc.gr`
- Στον firewall του cloud provider άνοιξε μόνο **22/tcp, 80/tcp και 443/tcp**.
- Χρειάζεσαι πρόσβαση διαχειριστή σε Google Cloud, Microsoft Entra, WatchGuard Cloud και στον λογαριασμό email/SMTP.

**Έλεγχος:**

```bash
for h in geniusnetsoc.gr www.geniusnetsoc.gr api.geniusnetsoc.gr; do dig +short "$h"; done
```

Πρέπει να επιστρέφεται η IP του VM και για τα τρία ονόματα πριν ζητηθεί HTTPS πιστοποιητικό.

---

## Βήμα 1 — Πακέτα και Docker

```bash
apt-get update
apt-get install -y ca-certificates curl gnupg git jq openssl python3 postgresql-client dnsutils ufw unzip
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release; echo $VERSION_CODENAME) stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
```

**Έλεγχος:**

```bash
docker version
docker compose version
```

Το Compose πρέπει να είναι έκδοση 2.x.

---

## Βήμα 2 — Firewall

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow from 172.16.0.0/12 to any port 8000 proto tcp
ufw --force enable
```

Ο κανόνας για τη θύρα 8000 επιτρέπει στο nginx container να φτάσει στο backend. Η θύρα 8000 **δεν πρέπει να είναι δημόσια ανοιχτή στο Internet**.

Το WatchGuard χρειάζεται μόνο **εξερχόμενο HTTPS 443** από το VM προς `api.deu.cloud.watchguard.com`. Δεν ανοίγεις εισερχόμενη θύρα για WatchGuard.

**Έλεγχος:**

```bash
ufw status verbose
```

Πρέπει να φαίνονται SSH, 80, 443 και ο περιορισμένος κανόνας για 8000. Αν έχεις περιορίσει και την εξερχόμενη κίνηση, επίτρεψε εξερχόμενο TCP 443.

---

## Βήμα 3 — Ανέβασμα αρχείων στο VM, με αυτή τη σειρά

### 3.1 Backend — επίσημο Docker stack

```bash
git clone --depth 1 https://github.com/supabase/supabase /tmp/supabase
mkdir -p /opt/stack
cp -r /tmp/supabase/docker /opt/stack/supabase
rm -rf /tmp/supabase
```

### 3.2 Portal — ο δικός σου κώδικας

**Τρόπος Α — GitHub, προτείνεται:** σύνδεσε πρώτα το project με GitHub και μετά:

```bash
git clone https://github.com/<λογαριασμός>/<repo>.git /opt/portal
```

**Τρόπος Β — zip από τον υπολογιστή σου:**

```bash
# Στον υπολογιστή σου:
scp portal.zip root@<IP-VM>:/opt/

# Στο VM:
cd /opt
unzip portal.zip -d portal
```

Αν το zip περιέχει έναν επιπλέον εσωτερικό φάκελο, μετακίνησε τα περιεχόμενα έτσι ώστε το `docker-compose.yml` να βρίσκεται απευθείας στο `/opt/portal/docker-compose.yml`.

Τα παρακάτω πρέπει να υπάρχουν:

| Αρχείο / φάκελος | Ρόλος |
|---|---|
| `scripts/setup-self-host.sh` | `prepare`, `doctor`, `backend`, `migrate`, `https`, `check`, `mcp-stage`, `mcp-check` |
| `scripts/prepare-self-host-env.py` | Δημιουργεί μία φορά τα `.env` και τα τυχαία κλειδιά |
| `scripts/apply-self-hosted-migrations.sh` | Εφαρμόζει migrations με σειρά και ledger |
| `scripts/stage-vm-mcp.py` | Φτιάχνει ξεχωριστό MCP bundle για το VM |
| `scripts/check-vm-mcp.py` | Δημόσιοι έλεγχοι ετοιμότητας MCP/OAuth |
| `supabase/migrations/` | Παλαιότερες migrations — τρέχουν πρώτες |
| `drizzle/migrations/` | Νεότερες custom SQL migrations — τρέχουν δεύτερες |
| `supabase/functions/` | Backend functions, μαζί με `watchguard-connection` |
| `docker/selfhost/portal.override.yml` | Πρόσθετες ρυθμίσεις auth/functions χωρίς αλλαγή του upstream Compose |
| `docker/proxy/` | nginx και Certbot |
| `Dockerfile`, `docker-compose.yml`, `docker-compose.proxy.yml` | Build και εκκίνηση portal/proxy |
| `SELF-HOST-MCP.md` | Αναλυτικές, προαιρετικές οδηγίες MCP |

**Έλεγχος:**

```bash
ls /opt/stack/supabase/docker-compose.yml
ls /opt/stack/supabase/.env.example
ls /opt/portal/scripts/setup-self-host.sh
ls /opt/portal/supabase/functions/watchguard-connection/index.ts
cd /opt/portal && bash scripts/setup-self-host.sh
```

Η τελευταία εντολή πρέπει να εμφανίσει τη λίστα με όλες τις διαθέσιμες εντολές, χωρίς να ξεκινήσει κάτι.

---

## Βήμα 4 — Δημιουργία των `.env` — script 1

```bash
cd /opt/portal
bash scripts/setup-self-host.sh prepare
```

Το script:

- δημιουργεί `/opt/stack/supabase/.env` με τυχαία κλειδιά, αν δεν υπάρχει,
- δημιουργεί `/opt/portal/.env` με το δημόσιο `ANON_KEY` του VM,
- αντιγράφει το `portal.override.yml` στο backend,
- **δεν αντικαθιστά** υπάρχοντα `.env` και κλειδιά.

Το `AZURE_AD_ENC_KEY` χρησιμοποιείται και για την κρυπτογράφηση των WatchGuard credentials. Πρέπει να παραμείνει σταθερό και να μπει σε ασφαλές backup· αν χαθεί ή αλλάξει, τα ήδη αποθηκευμένα credentials δεν αποκρυπτογραφούνται.

> Αν γράψει «already exists», σταμάτα και έλεγξε χειροκίνητα τα αρχεία. Μην σβήσεις παλιά `.env` για να ξανατρέξεις το `prepare`.

---

## Βήμα 5 — Google, Microsoft και SMTP

### 5.1 Google Cloud

Στο `console.cloud.google.com`:

1. OAuth consent screen → External → Publish.
2. Credentials → OAuth client ID → **Web application**.
3. Authorized JavaScript origins: `https://geniusnetsoc.gr`.
4. Authorized redirect URIs: **ακριβώς** `https://api.geniusnetsoc.gr/auth/v1/callback`.

### 5.2 Microsoft Entra

Στο `entra.microsoft.com`:

1. App registrations → New registration. Επίλεξε multi-tenant αν συνδέονται χρήστες άλλων εταιρειών.
2. Redirect URI τύπου **Web**: **ακριβώς** `https://api.geniusnetsoc.gr/auth/v1/callback`.
3. Certificates & secrets → New client secret → κράτα το **Value**, όχι το Secret ID.
4. API permissions, Delegated: `openid`, `profile`, `email`, `offline_access`, `User.Read` → Grant admin consent.
5. Token configuration → Add optional claim για ID token → `email`.

### 5.3 Backend `.env`

Άνοιξε το αρχείο:

```bash
nano /opt/stack/supabase/.env
```

Συμπλήρωσε ή άλλαξε μόνο τις παρακάτω τιμές:

```dotenv
SITE_URL=https://geniusnetsoc.gr
API_EXTERNAL_URL=https://api.geniusnetsoc.gr
SUPABASE_PUBLIC_URL=https://api.geniusnetsoc.gr
ADDITIONAL_REDIRECT_URLS=https://geniusnetsoc.gr/**,https://www.geniusnetsoc.gr/**
ENABLE_EMAIL_SIGNUP=true
ENABLE_EMAIL_AUTOCONFIRM=false
ENABLE_ANONYMOUS_USERS=false

GOTRUE_EXTERNAL_GOOGLE_ENABLED=true
GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID=<Google Client ID>
GOTRUE_EXTERNAL_GOOGLE_SECRET=<Google Client secret>

GOTRUE_EXTERNAL_AZURE_ENABLED=true
GOTRUE_EXTERNAL_AZURE_CLIENT_ID=<Application client ID>
GOTRUE_EXTERNAL_AZURE_SECRET=<Secret VALUE>
GOTRUE_EXTERNAL_AZURE_URL=https://login.microsoftonline.com/common/v2.0

SMTP_ADMIN_EMAIL=noreply@geniusnetsoc.gr
SMTP_HOST=<SMTP server>
SMTP_PORT=587
SMTP_USER=<SMTP user>
SMTP_PASS=<SMTP password>
SMTP_SENDER_NAME=GeniusNet Portal
```

Για Microsoft single-tenant χρησιμοποίησε αντί για `common`:

```dotenv
GOTRUE_EXTERNAL_AZURE_URL=https://login.microsoftonline.com/<tenant-id>/v2.0
```

Μην ενεργοποιήσεις ακόμη `GOTRUE_OAUTH_SERVER_ENABLED`· αυτό ανήκει στο προαιρετικό MCP βήμα.

### 5.4 Portal `.env`

```bash
nano /opt/portal/.env
```

Συμπλήρωσε:

```dotenv
LETSENCRYPT_EMAIL=<το email σου>
```

Οι παρακάτω τιμές πρέπει ήδη να υπάρχουν από το `prepare`:

```dotenv
VITE_SUPABASE_URL=https://api.geniusnetsoc.gr
VITE_SUPABASE_PROJECT_ID=selfhosted
VITE_MCP_OAUTH_ISSUER=https://api.geniusnetsoc.gr/auth/v1
```

Το `VITE_SUPABASE_PUBLISHABLE_KEY` πρέπει να είναι ίδιο με το `ANON_KEY` του backend. Μην το αντικαταστήσεις με κλειδί από άλλο περιβάλλον.

> Μετά την πρώτη εκκίνηση μην αλλάξεις πρόχειρα `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY`, `POSTGRES_PASSWORD` ή `AZURE_AD_ENC_KEY`.

---

## Βήμα 6 — Έλεγχος ρυθμίσεων — script 2

```bash
cd /opt/portal
bash scripts/setup-self-host.sh doctor
```

Τυπώνει `OK` ή `FAIL` χωρίς να εμφανίσει secrets. Πριν ξεκινήσει το backend είναι αναμενόμενο να αποτύχουν μόνο οι έλεγχοι `backend on :8000` και `proxy reaches backend`. Όλοι οι έλεγχοι DNS, αρχείων, κλειδιού portal, `SITE_URL`, `API_EXTERNAL_URL`, Google και Microsoft πρέπει να περνούν.

---

## Βήμα 7 — Εκκίνηση backend και functions — script 3

```bash
cd /opt/portal
bash scripts/setup-self-host.sh backend
```

Το script αντιγράφει τις functions στο backend, συμπεριλαμβανομένης της `watchguard-connection`, κατεβάζει images, ξεκινά τα containers και περιμένει τη βάση. Το Cloud-generated `mcp` δεν αντιγράφεται αυτόματα· το VM MCP φτιάχνεται ξεχωριστά στο Βήμα 14.

Η πρώτη εκκίνηση μπορεί να διαρκέσει 5–10 λεπτά.

**Έλεγχος:**

```bash
curl -fsS http://127.0.0.1:8000/auth/v1/health
docker ps --format '{{.Names}}\t{{.Status}}' | grep supabase
ls /opt/stack/supabase/volumes/functions/watchguard-connection/index.ts
```

Πρέπει να επιστρέφεται health JSON, τα containers να είναι `Up` ή `healthy` και να υπάρχει η function WatchGuard.

Για πρόβλημα συγκεκριμένου container:

```bash
docker logs supabase-auth --tail 50
docker logs supabase-functions --tail 50
```

Μην στείλεις logs που περιέχουν tokens ή credentials.

---

## Βήμα 8 — Migrations βάσης — script 4

Πάρε πρώτα backup αν πρόκειται για υπάρχουσα εγκατάσταση. Σε νέα, κενή βάση συνέχισε:

```bash
cd /opt/portal
bash scripts/setup-self-host.sh migrate
```

Η σειρά είναι:

1. αρχεία από `supabase/migrations/`,
2. αρχεία από `drizzle/migrations/`,
3. καταγραφή κάθε επιτυχημένου αρχείου στο migration ledger.

Μην ξανατρέξεις χειροκίνητα migrations που έχουν ήδη καταγραφεί. Αν κάποιο αποτύχει, διόρθωσε την αιτία πριν συνεχίσεις· μην το δηλώσεις ως εφαρμοσμένο.

**Έλεγχος:**

```bash
docker exec supabase-db psql -U postgres -d postgres -Atc \
  "select count(*) from portal_migrations.applied_migrations"

docker exec supabase-db psql -U postgres -d postgres -Atc \
  "select to_regclass('public.customer_watchguard_settings')"
```

Ο δεύτερος έλεγχος πρέπει να επιστρέψει `customer_watchguard_settings`. Αν επιστρέψει κενό, δεν έχει εφαρμοστεί η WatchGuard migration.

---

## Βήμα 9 — Ανέβασμα και εισαγωγή δεδομένων

1. Εξήγαγε CSV μόνο από τους πίνακες που πρέπει να μεταφερθούν.
2. Έλεγξε τις στήλες και τα δεδομένα πριν την εισαγωγή.
3. Ανέβασέ τα:

```bash
# Στον υπολογιστή σου:
ssh root@<IP-VM> mkdir -p /opt/data
scp customers.csv customer_email_domains.csv products.csv contracts.csv root@<IP-VM>:/opt/data/
```

4. Εισαγωγή με τη σειρά εξαρτήσεων:

```bash
cd /opt/data
for t in customers customer_email_domains products contracts ai_assistant_settings softone_settings; do
  [ -f "$t.csv" ] || continue
  cols=$(head -1 "$t.csv")
  docker cp "$t.csv" supabase-db:/tmp/$t.csv
  docker exec supabase-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "\copy public.$t ($cols) FROM '/tmp/$t.csv' WITH CSV HEADER"
done
```

**Τι δεν μεταφέρεται με αυτά τα CSV:**

- χρήστες και συνδέσεις Google/Microsoft — συνδέονται ξανά,
- Azure credentials πελατών — ξαναμπαίνουν από το Admin,
- WatchGuard Access ID, passwords, API Keys και Account IDs — ξαναμπαίνουν ανά εταιρεία από το portal,
- κρυπτογραφημένες εγγραφές `customer_watchguard_settings` από άλλο περιβάλλον, επειδή το κλειδί κρυπτογράφησης είναι διαφορετικό.

Μετά την επιτυχή εισαγωγή, αφαίρεσε τα προσωρινά CSV από `/opt/data` και `/tmp` του database container αν περιέχουν ευαίσθητα δεδομένα.

---

## Βήμα 10 — Portal και HTTPS — script 5

```bash
cd /opt/portal
bash scripts/setup-self-host.sh https
```

Η διαδικασία χτίζει το portal, ξεκινά nginx σε HTTP, ζητά πιστοποιητικό Let's Encrypt για τα τρία domains και ενεργοποιεί HTTPS.

Αν αποτύχει το Certbot, έλεγξε πρώτα DNS, θύρα 80 και τυχόν provider firewall. Μην επαναλαμβάνεις συνεχώς αιτήματα πιστοποιητικού χωρίς διόρθωση.

---

## Βήμα 11 — Τελικός τεχνικός έλεγχος — script 6

```bash
cd /opt/portal
bash scripts/setup-self-host.sh check
bash scripts/setup-self-host.sh doctor
```

Πρέπει να επιστρέφονται:

- HTTP 200 στο `https://api.geniusnetsoc.gr/auth/v1/health`,
- `"google": true` και `"azure": true`,
- HTTP 200 στο `https://geniusnetsoc.gr/login`,
- όλα τα σχετικά `OK` από το `doctor`.

Στον browser, σε ιδιωτικό παράθυρο:

1. Άνοιξε `https://geniusnetsoc.gr/login`.
2. Δοκίμασε Google με υπάρχοντα λογαριασμό και επιβεβαίωσε επιστροφή στο portal.
3. Αποσυνδέσου και δοκίμασε Microsoft.
4. Δοκίμασε και πρώτη σύνδεση/εγγραφή νέου χρήστη, μόνο με λογαριασμό που έχεις άδεια να χρησιμοποιήσεις.

---

## Βήμα 12 — Καθολικοί διαχειριστές

Πρέπει να έχει κάνει **τουλάχιστον μία επιτυχή σύνδεση** ο κάθε λογαριασμός πριν εκτελέσεις το SQL:

- `john.zontos@gmail.com`
- `johnz@geniusnet.gr`

```bash
docker exec -i supabase-db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
insert into public.user_roles (user_id, role)
select u.id, r::public.app_role
from auth.users u
cross join unnest(array['admin', 'customer_admin']) as r
where lower(u.email) in ('john.zontos@gmail.com', 'johnz@geniusnet.gr')
on conflict (user_id, role) do nothing;

update public.profiles
set customer_id = null
where lower(email) in ('john.zontos@gmail.com', 'johnz@geniusnet.gr');
SQL
```

**Έλεγχος:**

```bash
docker exec supabase-db psql -U postgres -d postgres -c \
  "select u.email, r.role from auth.users u join public.user_roles r on r.user_id=u.id where lower(u.email) in ('john.zontos@gmail.com','johnz@geniusnet.gr') order by u.email, r.role"
```

Οι δύο λογαριασμοί πρέπει να έχουν ρόλο `admin`. Αποσύνδεση και νέα σύνδεση απαιτούνται αν ήταν ήδη συνδεδεμένοι.

---

## Βήμα 13 — WatchGuard Cloud, συσκευές και IP ανά εταιρεία

### 13.1 Τι χρειάζεσαι από το WatchGuard

Στο WatchGuard Cloud → Administration → Managed Access, επίλεξε κατά προτίμηση το **Read-only Access ID** και συγκέντρωσε:

- Access ID,
- τον **δικό του κωδικό Access ID**, όχι τον κωδικό σύνδεσης χρήστη,
- API Key,
- WatchGuard Account ID της συγκεκριμένης εταιρείας, συνήθως από **My Account**,
- προαιρετικό Audience μόνο αν το απαιτεί ο λογαριασμός.

Για Ευρώπη η περιοχή είναι **DEU**. Τα URLs συμπληρώνονται αυτόματα:

```text
Authentication API URL: https://api.deu.cloud.watchguard.com/oauth/token
API URL (base):          https://api.deu.cloud.watchguard.com/rest/
```

Δεν γράφεις αυτά τα credentials στο `.env` ή στο Docker Compose. Αποθηκεύονται κρυπτογραφημένα, ξεχωριστά ανά εταιρεία.

### 13.2 Αποθήκευση από το portal

1. Σύνδεση ως καθολικός admin.
2. **Admin → Συσκευές WatchGuard**.
3. Επίλεξε **Εταιρεία**.
4. Άνοιξε **Σύνδεση WatchGuard εταιρείας**.
5. Συμπλήρωσε:

| Πεδίο | Τιμή |
|---|---|
| Περιοχή | **Ευρώπη / EMEA (DEU)** |
| Δικαιώματα Access ID | **Read-only** για ανάγνωση συσκευών |
| Access ID | Η τιμή από Managed Access |
| Κωδικός Access ID | Ο κωδικός του συγκεκριμένου Access ID |
| API Key | Το API Key από WatchGuard |
| WatchGuard Account ID | Ο λογαριασμός της επιλεγμένης εταιρείας |
| Audience | Κενό αρχικά, εκτός αν ζητείται από WatchGuard |

6. Πάτησε **Αποθήκευση**.
7. Πάτησε **Έλεγχος ταυτοποίησης**.
8. Η λίστα συσκευών ανακτάται μετά από αποθηκευμένη σύνδεση και Account ID. Πάτησε **Ανανέωση** όταν χρειάζεται.

Ο πίνακας εμφανίζει ανά εταιρεία:

- όνομα και ID συσκευής,
- μοντέλο και serial number,
- **δημόσια IP**,
- κατάσταση σύνδεσης,
- firmware,
- Cloud ή τοπική διαχείριση.

Υπάρχει αναζήτηση με όνομα, μοντέλο, serial ή IP.

> Ο **Έλεγχος ταυτοποίησης** επιβεβαιώνει Access ID και κωδικό. Το API Key και το Account ID ελέγχονται πραγματικά όταν ζητηθούν οι συσκευές. Επιτυχής ταυτοποίηση μόνη της δεν αποδεικνύει ότι λειτουργεί η ανάκτηση συσκευών.

### 13.3 Μετά το login

Όταν λείπει σύνδεση WatchGuard, ο διαχειριστής portal ή εταιρείας μπορεί να δει τη φόρμα αμέσως μετά το login. Η επιλογή **«Παράλειψη»** επιτρέπει είσοδο στο portal και μεταγενέστερη συμπλήρωση. Οι απλοί χρήστες δεν διαχειρίζονται credentials.

Η σύνδεση διαχειρίζεται επίσης από τη Διαχείριση οργανισμού για εξουσιοδοτημένο διαχειριστή εταιρείας. Κάθε εταιρεία πρέπει να έχει το δικό της σωστό Account ID· μην αντιγράψεις credentials ή Account ID μίας εταιρείας σε άλλη.

### 13.4 Έλεγχος αποθήκευσης χωρίς αποκάλυψη κλειδιών

```bash
docker exec supabase-db psql -U postgres -d postgres -Atc \
  "select customer_id, region, last_test_ok, last_test_at, length(credentials_enc) > 0 as encrypted_payload from public.customer_watchguard_settings order by customer_id"
```

Μην εκτελέσεις αποκρυπτογράφηση ή εκτύπωση του `credentials_enc` για διαγνωστικούς λόγους. Η στήλη πρέπει να παραμένει κρυπτογραφημένη και προσβάσιμη μόνο μέσω της εξουσιοδοτημένης function.

---

## Βήμα 14 — MCP agents στο VM, προαιρετικό

Το MCP **δεν ενεργοποιείται αυτόματα** με το κανονικό backend setup. Χρειάζεται συμβατή έκδοση Auth, OAuth server/DCR, asymmetric signing keys και εξαίρεση μόνο για τη διαδρομή MCP στον functions router.

### 14.1 Προϋποθέσεις

- Το Βήμα 11 έχει περάσει και το API απαντά χωρίς 502.
- Έχεις πρόσφατο backup βάσης και `.env`.
- Έχεις ελέγξει τη διαδικασία signing-key migration της εγκατεστημένης έκδοσης Auth.
- Δεν αλλάζεις πρόχειρα JWT keys και δεν βάζεις browser session token σε agent.

Μετά τον έλεγχο signing keys, πρόσθεσε στο `/opt/stack/supabase/.env`:

```dotenv
GOTRUE_OAUTH_SERVER_ENABLED=true
GOTRUE_OAUTH_SERVER_ALLOW_DYNAMIC_REGISTRATION=true
```

Επανεκκίνησε μέσω installer:

```bash
cd /opt/portal
bash scripts/setup-self-host.sh backend
```

Αν η έκδοση Auth δεν υποστηρίζει OAuth server/DCR, σταμάτα εδώ για αναβάθμιση. Μην θέσεις συνολικά `FUNCTIONS_VERIFY_JWT=false`.

### 14.2 Παραγωγή VM bundle

```bash
cd /opt/portal
bash scripts/setup-self-host.sh mcp-stage
```

Το script τυπώνει προσωρινό φάκελο `/tmp/socportal-vm-mcp-*`. Το bundle χρησιμοποιεί:

```dotenv
VITE_MCP_OAUTH_ISSUER=https://api.geniusnetsoc.gr/auth/v1
```

Δεν ενεργοποιεί υπηρεσία και δεν πρέπει να αντικατασταθεί με Cloud-generated `supabase/functions/mcp/index.ts`.

### 14.3 Router, εγκατάσταση bundle και έλεγχος

1. Έλεγξε τον upstream functions router. Το MCP χρειάζεται discovery και 401 με `WWW-Authenticate` από το SDK, όχι από το γενικό JWT gate.
2. Κράτησε backup router και παλιού bundle.
3. Κάνε εξαίρεση **μόνο για `/functions/v1/mcp`**, διατηρώντας JWT gate στις υπόλοιπες functions.
4. Αντίγραψε το staged `mcp` directory στο `/opt/stack/supabase/volumes/functions/mcp`.
5. Επανεκκίνησε functions και ξαναχτίσε το portal.
6. Τρέξε:

```bash
cd /opt/portal
bash scripts/setup-self-host.sh mcp-check
```

Οι δημόσιοι έλεγχοι δεν αντικαθιστούν πραγματικό OAuth round-trip.

### 14.4 Προσθήκη agent

```text
Name: SocPortal VM
URL: https://api.geniusnetsoc.gr/functions/v1/mcp
Authentication: OAuth
```

Συνδέσου με Google ή Microsoft, εγκρίνε την εφαρμογή και έλεγξε ότι εμφανίζονται τα 7 εργαλεία:

- `get_my_contracts`
- `get_my_devices`
- `get_my_licenses`
- `get_copilot_usage`
- `get_my_tickets`
- `create_ticket`
- `add_ticket_message`

Πρώτη κλήση: μόνο `get_my_tickets` με `status=all`. Μην δημιουργήσεις ticket ή απάντηση ως μέρος του απλού ελέγχου.

Αναλυτικές προϋποθέσεις και έλεγχοι: `SELF-HOST-MCP.md`.

---

## Βήμα 15 — Backup

Το backup πρέπει να περιλαμβάνει **και τη βάση και τα αρχεία ρυθμίσεων**. Χωρίς το αρχικό `AZURE_AD_ENC_KEY`, ακόμη και restored βάση δεν μπορεί να διαβάσει αποθηκευμένα Azure/WatchGuard credentials.

```bash
install -m 700 -d /opt/backups
cp --preserve=mode /opt/stack/supabase/.env /opt/backups/backend.env
chmod 600 /opt/backups/backend.env

( crontab -l 2>/dev/null; echo '0 3 * * * docker exec supabase-db pg_dump -U postgres postgres | gzip > /opt/backups/db-$(date +\%F).sql.gz' ) | crontab -
```

Κράτα αντίγραφο εκτός VM σε κρυπτογραφημένο, περιορισμένης πρόσβασης αποθηκευτικό χώρο. Μην βάλεις τα backups στο GitHub ή σε δημόσιο storage. Δοκίμασε restore σε ξεχωριστό περιβάλλον πριν βασιστείς στο backup.

---

## Ενημέρωση σε νέα έκδοση κώδικα

Πάρε πρώτα backup. Στη συνέχεια:

```bash
cd /opt/portal
git pull
bash scripts/setup-self-host.sh backend
bash scripts/setup-self-host.sh migrate
docker compose --env-file .env -f docker-compose.yml -f docker-compose.proxy.yml up -d --build
bash scripts/setup-self-host.sh check
bash scripts/setup-self-host.sh doctor
```

Το `backend` ξανααντιγράφει τη `watchguard-connection`. Αν ενημερώνεται και MCP, ακολούθησε ξανά μόνο το Βήμα 14 με `mcp-stage`, backup router/bundle και `mcp-check`· μην αντιγράψεις Cloud MCP bundle.

Αν αλλάξει μόνο OAuth/SMTP ρύθμιση στο backend `.env`, χρειάζεται εκ νέου `backend`. Αν αλλάξει `VITE_*` ρύθμιση, χρειάζεται **νέο build του portal**, όχι απλή επανεκκίνηση.

---

## Όταν κάτι δεν παίζει

Τρέξε πρώτα:

```bash
cd /opt/portal
bash scripts/setup-self-host.sh doctor
```

Στείλε μόνο τις γραμμές `FAIL`, χωρίς κλειδιά, tokens, passwords ή πλήρεις κρυπτογραφημένες τιμές.

| Σύμπτωμα | Έλεγχος / λύση |
|---|---|
| `api.geniusnetsoc.gr` → 502 | UFW/provider firewall, `curl -fsS http://127.0.0.1:8000/auth/v1/health`, logs auth/functions |
| Καμία απάντηση από το site | VM κλειστό ή θύρες 80/443 κλειστές |
| «Unsupported provider» | Google/Azure enabled και client ID/secret στο backend `.env`, μετά `backend` |
| Google `redirect_uri_mismatch` / Microsoft `AADSTS50011` | Callback ακριβώς `https://api.geniusnetsoc.gr/auth/v1/callback` |
| Microsoft «Error getting user email» | Προαιρετικό ID-token claim `email` και σωστό tenant |
| Μετά το login πας σε `localhost` | Λάθος `SITE_URL` ή redirect allow-list |
| «Invalid API key» | Το portal public key δεν ταιριάζει με το backend `ANON_KEY` |
| Certbot αποτυγχάνει | DNS, θύρα 80, provider firewall |
| WatchGuard «ρύθμιση κρυπτογράφησης» | Λείπει ή άλλαξε το `AZURE_AD_ENC_KEY`· επανάφερε το αρχικό από ασφαλές backup |
| WatchGuard ταυτοποίηση αποτυγχάνει | Περιοχή DEU, Access ID, δικός του κωδικός και προαιρετικό Audience |
| Ταυτοποίηση ΟΚ αλλά συσκευές 401/403 | API Key, Account ID, Managed Access δικαιώματα και πρόσβαση στον συγκεκριμένο λογαριασμό |
| Δεν εμφανίζονται συσκευές | Αποθηκευμένη σύνδεση + Account ID, μετά **Ανανέωση**· έλεγξε ότι ο λογαριασμός έχει συσκευές |
| MCP δίνει γενικό 401 χωρίς OAuth metadata | Εξαίρεση router μόνο για MCP· όχι καθολικό `FUNCTIONS_VERIFY_JWT=false` |
| MCP discovery από άλλο περιβάλλον | Νέο `mcp-stage` από τον κώδικα του VM και νέο portal build με σωστό issuer |

## Γνωστοί περιορισμοί και τι πρέπει να δοκιμαστεί στο VM

- Το SharePoint δεν έχει ολοκληρωμένη λειτουργία εκτός Lovable Cloud.
- Η πραγματική ταυτοποίηση WatchGuard και η ανάκτηση συσκευών πρέπει να δοκιμαστούν με τα δικά σας credentials, μόνο μέσα από το portal.
- Η πραγματική προσθήκη MCP agent απαιτεί έλεγχο της έκδοσης Auth, signing keys και router του VM.
- Οι παραπάνω εντολές και η σειρά των scripts τεκμηριώνονται για Ubuntu 22.04/24.04, αλλά η πλήρης εγκατάσταση δεν έχει εκτελεστεί σε πραγματικό VM από αυτό το περιβάλλον.
