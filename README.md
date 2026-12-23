# Imprint

Imprint is a crowdsourcing platform where people look at street photos and say which objects get in the way on a sidewalk. A model suggests the objects, people decide which ones are obstructions, and their answers are used to retrain the model.

It was built for research on sidewalk obstructions in Metro Manila. Data collection has ended and the public site is offline.

## What it does

**Contributors**
1. Say whether the photo has a sidewalk or only a path.
2. Check each suggested object, say whether it gets in their way and how much, and draw any object that was missed.
3. Rate the sidewalk as a whole.

They also have a guided tutorial, a dashboard with their past sessions, and a leaderboard.

**Annotators** label photos for training the models. They sort objects into 18 categories and outline the sidewalk.

**Admins** have a page for accounts, data quality, the photo pool and the progress toward the next retraining.

## Built with

Next.js 16, React 19, MongoDB, NextAuth, Tailwind CSS and three.js. The tests use Vitest.

## Run it on your computer

You only need [Docker](https://www.docker.com). This starts the site, its database and the photo server:

```bash
git clone https://github.com/dlsudatasci/imprint.git
cd imprint
docker compose up --build
```

The first time takes a few minutes. When lines starting with `web-1` appear, open http://localhost:3000.

### Try it

A new install comes with three photos and three accounts, all with the password `imprint-sample`:

| Username | What to try |
|---|---|
| `contributor` | the tutorial, a session of three photos, the dashboard |
| `annotator` | labeling photos and outlining sidewalks |
| `admin` | the admin page, at `/admin` |

These are for trying the site on your own computer, so only your computer can open it.

### Everyday commands

| Command | What it does |
|---|---|
| `docker compose up` | starts the site again, with everything saved so far |
| `docker compose down` | stops it and keeps the data |
| `docker compose down -v` | stops it and **deletes the database** |
| `docker compose up --build` | starts it after the code has changed |

If port 3000 is taken, use another one, such as `IMPRINT_PORT=3100 docker compose up`.

### Use your own photos

The street photos, models and collected answers of the original study are not in this repository. To load photos:

1. Start with an empty database: `docker compose down -v`, then `SAMPLE_DATA=false docker compose up --build`.
2. Put the photos and their data files in a folder named `photos` here. Git ignores it.
3. Run the scripts in the order given under "Load the photos and the data" in [DEPLOYMENT.md](DEPLOYMENT.md). Each one runs like this:

   ```bash
   docker compose run --rm setup node scripts/import-images.mjs --file /photos/image_records.json --dry-run
   ```

4. Sign up on the site, then make your account an admin. Sign out and in again to see the change.

   ```bash
   docker compose run --rm setup node scripts/set-role.mjs --email you@example.com --role admin
   ```

### Email, Google sign-in and the map

These stay off until you add their settings. Copy `.env.example` to `.env`, fill in the ones you want, and run `docker compose up --build`. A contributor who signs up with a password must confirm their email, so new contributors need the email settings.

## Change the code

This runs the same site, and your edits show up as you save:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

The tests and checks run without Docker. They need [Node 22](https://nodejs.org) (22.22.2 or newer) and [Yarn 1](https://classic.yarnpkg.com). With [nvm](https://github.com/nvm-sh/nvm), `nvm install` reads the version from `.nvmrc`. Then run `yarn install`.

## Commands

| Command | What it does |
|---|---|
| `yarn test` | runs the tests |
| `yarn lint` | checks the code style and the design tokens |
| `yarn build` | makes the production build |
| `node scripts/check-install.mjs` | uses a new Docker install the way a person would, to check that it works |

The scripts in `scripts/` manage the photos, roles and exports. Each one explains its options at the top of the file.

## Where things are

| Folder | What is in it |
|---|---|
| `src/pages` | the pages, and the server routes in `src/pages/api` |
| `src/features` | the parts of each page, such as annotating, the tutorial and the admin tabs |
| `src/ui` | shared components and the annotation tool |
| `src/util` | shared logic, with the rules for checking data in `src/util/validators` |
| `scripts` | command-line tools for the database |
| `docker-compose.yml` | the setup for one computer |
| `deploy` | the setup for a public server |
| `docs/design-system` | the colors, type and components |

## Put it online

See [DEPLOYMENT.md](DEPLOYMENT.md).

## Contact

For questions about the platform or the research, email [francis_bawa@dlsu.edu.ph](mailto:francis_bawa@dlsu.edu.ph).
