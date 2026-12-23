<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/images/logo/browser.jpg">
  <img src="public/images/logo/imprint.png" alt="" height="96">
</picture>

# Leveraging Human-in-the-Loop Crowdsourcing for Richer Perception Data in Streetscape Evaluation

**Imprint**, a platform for learning what blocks a sidewalk from the people who use it

Francis Bawa<br>
Human-X Interactions Lab, De La Salle University

<p>
  <img src="docs/logos/dlsu.png" alt="De La Salle University" height="68">&nbsp;&nbsp;&nbsp;
  <img src="docs/logos/ccs.png" alt="College of Computer Studies" height="68">&nbsp;&nbsp;&nbsp;
  <img src="docs/logos/hxil.png" alt="Human-X Interactions Lab" height="68">
</p>

[![Docker install](https://github.com/dlsudatasci/imprint/actions/workflows/docker.yml/badge.svg)](https://github.com/dlsudatasci/imprint/actions/workflows/docker.yml)
![Next.js 16](https://img.shields.io/badge/Next.js-16-111827)
![React 19](https://img.shields.io/badge/React-19-004aad)
![MongoDB 8](https://img.shields.io/badge/MongoDB-8-008a17)
![Node 22](https://img.shields.io/badge/Node-22-4b5563)

[Overview](#overview) · [Quick start](#quick-start) · [Screens](#screens) · [Use your own photos](#use-your-own-photos) · [Change the code](#change-the-code) · [Contact](#contact)

<br>

<img src="public/images/email/how-it-works.gif" alt="A contributor looks at a street photo, answers two questions for each boxed object, says no to one off the sidewalk, and draws one that was missed" width="720">

</div>

## Overview

Imprint is a crowdsourcing platform where people look at street photos and say which objects get in the way on a sidewalk. A model suggests the objects, people decide which ones are obstructions, and their answers are used to retrain the model.

It was built for research on sidewalk obstructions in Metro Manila. Data collection has ended and the public site is offline, but anyone can [run it on their own computer](#quick-start).

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/figures/overview-dark.svg">
  <img src="docs/figures/overview-light.svg" alt="A street photo gets boxes and hints, people say which objects would block their way, and the model is trained again with their answers and gives new hints" width="900">
</picture>
</div>

### Who uses it

**Contributors**
1. Say whether the photo has a sidewalk or only a path.
2. Check each suggested object, say whether it gets in their way and how much, and draw any object that was missed.
3. Rate the sidewalk as a whole.

They also have a guided tutorial, a dashboard with their past sessions, and a leaderboard.

**Annotators** label photos for training the models. They sort objects into 18 categories and outline the sidewalk.

**Admins** have a page for accounts, data quality, the photo pool and the progress toward the next retraining.

## Quick start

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

## Screens

Taken from a new install, with its sample photos and accounts.

| Contributor | Annotator |
|:---:|:---:|
| <img src="docs/screenshots/contributor.jpg" alt="The annotation page: one object is open with the question Is it on the sidewalk, beside the questions that rate the sidewalk"> | <img src="docs/screenshots/annotator.jpg" alt="The annotator's first step: a photo with suggested boxes beside the list of 18 categories"> |
| Judges each object, then rates the sidewalk | Checks every box against 18 categories |
| **Dashboard** | **Admin** |
| <img src="docs/screenshots/dashboard.jpg" alt="A contributor's dashboard with a recent session and the length of sidewalk they helped map"> | <img src="docs/screenshots/admin.jpg" alt="The admin page's overview with counts of contributors, annotations and sessions"> |
| Past sessions and progress | Accounts, data quality, the photo pool and retraining |

## Use your own photos

The street photos, models and collected answers of the original study are not in this repository.

<details>
<summary><b>How to load photos</b></summary>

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

</details>

<details>
<summary><b>Email, Google sign-in and the map</b></summary>

These stay off until you add their settings. Copy `.env.example` to `.env`, fill in the ones you want, and run `docker compose up --build`. A contributor who signs up with a password must confirm their email, so new contributors need the email settings.

</details>

## Change the code

This runs the same site, and your edits show up as you save:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

The tests and checks run without Docker. They need [Node 22](https://nodejs.org) (22.22.2 or newer) and [Yarn 1](https://classic.yarnpkg.com). With [nvm](https://github.com/nvm-sh/nvm), `nvm install` reads the version from `.nvmrc`. Then run `yarn install`.

| Command | What it does |
|---|---|
| `yarn test` | runs the tests |
| `yarn lint` | checks the code style and the design tokens |
| `yarn build` | makes the production build |
| `node scripts/check-install.mjs` | uses a new Docker install the way a person would, to check that it works |

The scripts in `scripts/` manage the photos, roles and exports. Each one explains its options at the top of the file.

### Built with

Next.js 16, React 19, MongoDB, NextAuth, Tailwind CSS and three.js. The tests use Vitest.

### Where things are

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
