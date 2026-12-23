# Deploying Imprint

This is for a public server. To run Imprint on your own computer, see the [README](README.md).

Imprint runs on Coolify from one compose file, `deploy/coolify/docker-compose.yml`, with three services:

| Service | What it does |
|---|---|
| `web` | nginx. Serves the street photos from the `corpus` volume and passes everything else to the app |
| `app` | the Next.js app, built from `Dockerfile` |
| `mongo` | MongoDB 8. It has no domain, so it can't be reached from outside |

## First setup

### 1. Create the service

In Coolify, add this repository as a new resource:

- **Build Pack:** Docker Compose
- **Docker Compose Location:** `/deploy/coolify/docker-compose.yml`
- **Domain:** on the `web` service only

### 2. Set the environment variables

| Variable | What it is |
|---|---|
| `NEXTAUTH_URL` | the exact address people type, with no slash at the end. Sign-in and the links in emails use it |
| `NEXTAUTH_SECRET` | a new random key, from `openssl rand -base64 32`. Changing it later signs everyone out |
| `MONGO_ROOT_PASSWORD`, `MONGO_APP_PASSWORD` | new random passwords, from `openssl rand -hex 24` |
| `EMAIL_SERVICE`, `EMAIL_USER`, `EMAIL_PASS` | the account that sends emails. For Gmail, `EMAIL_PASS` is an App Password, not the account's password |
| `GOOGLE_ID`, `GOOGLE_SECRET` | Google sign-in. In Google Cloud Console, the redirect URI must be `<NEXTAUTH_URL>/api/auth/callback/google` |
| `NEXT_PUBLIC_CARTO_KEY` | the home page map's key. Tick **Build Variable** |
| `RETRAINING_NOTIFY_EMAIL` | optional, see "Retraining email" |

After changing a variable, use **Redeploy**. A restart does not pick it up.

### 3. Create the app's database account

After the first deploy, in the `mongo` service's terminal:

```bash
mongosh -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --quiet --eval 'db.getSiblingDB("imprint").createUser({user:"imprint_app",pwd:process.env.MONGO_APP_PASSWORD,roles:[{role:"readWrite",db:"imprint"}]}); print("created")'
```

Then restart the `app` service.

### 4. Load the photos and the data

The scripts run from a laptop with `MONGODB_URI` and `MONGODB_DB` set for the database being changed. For a new database, in this order:

1. Copy the photos into the `corpus` volume.
2. `scripts/import-images.mjs` adds the photo records.
3. `scripts/apply-roles.mjs` sets which photos annotators and contributors see.
4. `scripts/write-detector-boxes.mjs` adds the detector's boxes.
5. `scripts/set-tau.mjs` sets the confidence threshold for suggestions.
6. `scripts/update-predictions.mjs` adds the classifier's proposals.
7. `npm run db:indexes` creates the database indexes.

**Always run `npm run db:indexes` before opening the site**, also on a restored database. The indexes stop two accounts from sharing an email or username, and one person from having two open sessions. It is safe to run again, and it reports duplicates instead of failing.

Each script's options are at the top of its file. All of them except `db:indexes` can check first without writing anything.

### 5. Check it

`<NEXTAUTH_URL>/api/health` answers `{"status":"ok","database":"connected"}`. It answers 503 when the app is up but the database can't be reached.

## Backups

Add a daily scheduled task on the `mongo` service. It keeps the 14 newest backups:

```bash
mongodump -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --db imprint --gzip --archive=/backups/imprint-$(date +%Y%m%d-%H%M%S).archive.gz && ls -1t /backups/imprint-*.archive.gz | tail -n +15 | xargs -r rm -f
```

They are stored on the same server, so keep a copy somewhere else too.

## Accounts

**Roles.** New accounts are contributors. An admin can make someone an annotator in the admin page's Accounts tab. The first admin is set with `npm run db:set-role`.

**Sign-up settings.** Both are off unless added to the `app` service's `environment` in the compose file. Neither changes existing accounts, and the Accounts tab shows a notice while one is on.

- `SIGNUP_ROLE=annotator` makes every new account an annotator. Turn it off before contributors sign up.
- `SIGNUP_PILOT=true` marks new contributors as pilot accounts. Use it on a test site only.

**Email confirmation.** A contributor with a password account must confirm their email before annotating. The link works for 24 hours, and a new one can be sent every five minutes. Annotators, admins and Google accounts don't need to.

## Retraining email

When the usable contributor answers reach the next retraining target, the site sends one email to `RETRAINING_NOTIFY_EMAIL`. Without that variable, nothing is sent. The admin page's Retraining tab shows the same count.

## Rate limiting

`deploy/coolify/nginx.conf` limits password sign-in, sign-up and password reset to 10 requests a minute per visitor, with 5 more allowed at once. A refused request gets a 429, and the form asks the person to wait a minute.

The limit counts by the visitor's address, which nginx reads from Coolify's proxy. If the `web` service's log shows the same address for everyone, fix `set_real_ip_from` in that file first. Otherwise one busy visitor locks everyone out.

To check it, send eight empty sign-ups. The first ones answer 422 and the last ones 429:

```bash
for i in $(seq 1 8); do curl -s -o /dev/null -w "%{http_code}\n" -X POST -H "Content-Type: application/json" -d '{}' <NEXTAUTH_URL>/api/auth/register; done
```

## Known gaps

- **No Content-Security-Policy.** The other standard security headers are set in `next.config.js`. The site loads Google Fonts, Google sign-in and map tiles, so a policy has to be tested against each of them first.
- **A password reset doesn't sign out other devices.** Existing sessions last until they expire.
- **`telemetry_logs` keeps growing.** Nothing deletes old entries.
