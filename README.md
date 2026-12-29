# Dispatch

Deliveries for a small fleet: a map, the best order of stops, a page for each driver and one for each customer.

**Live:** https://dispatch-roan.vercel.app

## What it does

- A map of a made-up town, drawn in SVG: choose a driver, press the pins, and they are on the run
- One button puts a run's stops in a better order (nearest first, then improved until nothing helps), and says how many blocks it saves
- A page for each driver, opened with a link: the next address, and two buttons
- A page for each customer: how many stops away their delivery is, with the van moving on the map
- Orders with search and filters, and a second try for the ones nobody was home for
- A demo to try without an account

## How it is built

- Angular 22 without zones: standalone components, signals, `resource`, signal forms
- Supabase for accounts and data. The key in `environment.ts` is the project's public one, made to be seen: Row Level Security is what protects the data.
- Angular CDK for dialogs and menus, Tailwind CSS 4, Transloco in English and Arabic, light and dark
- The driver's and the customer's links can't be guessed, and each shows only what its holder may see: a customer never learns whose doors come before theirs

## Run it

```bash
pnpm install
pnpm dev
```

Put your Supabase project's URL and publishable key in `src/environments`. Run `supabase/migrations` on the project, add the `dispatch` schema under **Settings → Data API → Exposed schemas**, and turn on **Authentication → Sign In / Up → Allow anonymous sign-ins** for the demo.

`pnpm check` runs the formatting, lint, tests and the build.

Typefaces: Overpass, made after the letters of American road signs, and Cairo.
