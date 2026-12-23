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

You need [Node 22](https://nodejs.org) (22.22.2 or newer), [Yarn 1](https://classic.yarnpkg.com) and [Docker](https://www.docker.com) for the database.

1. Clone the repository and install the packages. With [nvm](https://github.com/nvm-sh/nvm), `nvm install` reads the Node version from `.nvmrc`.

   ```bash
   git clone https://github.com/dlsudatasci/imprint.git
   cd imprint
   nvm install
   yarn install
   ```

2. Make your settings file. Each setting is explained inside it.

   ```bash
   cp .env.example .env
   ```

   Set `NEXTAUTH_SECRET` to the output of `openssl rand -base64 32`. The email, Google and map settings can stay empty, but those features won't work without them.

3. Start the database and create its indexes.

   ```bash
   docker compose -f docker-compose.dev.yml up -d mongo
   npm run db:indexes
   ```

4. Start the site and open http://localhost:3000.

   ```bash
   yarn dev
   ```

5. Sign up on the site, then make your account an admin. Sign out and in again to see the change.

   ```bash
   npm run db:set-role -- --email you@example.com --role admin
   ```

The repository has no street photos to annotate, model files or collected data, so a session can't start yet. The tutorial and the annotation guide at `/demo` work without them. "Load the photos and the data" in [DEPLOYMENT.md](DEPLOYMENT.md) explains how to add them.

## Commands

| Command | What it does |
|---|---|
| `yarn dev` | starts the site for development |
| `yarn test` | runs the tests |
| `yarn lint` | checks the code style and the design tokens |
| `yarn build` | makes the production build |

The scripts in `scripts/` manage the photos, roles and exports. Each one explains its options at the top of the file.

## Where things are

| Folder | What is in it |
|---|---|
| `src/pages` | the pages, and the server routes in `src/pages/api` |
| `src/features` | the parts of each page, such as annotating, the tutorial and the admin tabs |
| `src/ui` | shared components and the annotation tool |
| `src/util` | shared logic, with the rules for checking data in `src/util/validators` |
| `scripts` | command-line tools for the database |
| `deploy` | the server setup |
| `docs/design-system` | the colors, type and components |

## Put it online

See [DEPLOYMENT.md](DEPLOYMENT.md).

## Contact

For questions about the platform or the research, email [francis_bawa@dlsu.edu.ph](mailto:francis_bawa@dlsu.edu.ph).
