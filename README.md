# Karteikarten

A small flashcard app in German for literary history: epochs, works, quotations and terms. It has no daily limits. A counter shows how often each epoch has been learned, and what has been learned least comes first.

Everything is stored on the device first, so it works without internet. With a Supabase project it also syncs between devices.

## Run it

Needs Node 24 and pnpm.

```bash
pnpm install
pnpm dev
```

Without further settings the app stays on the device and shows no sign-in. To sync, run `supabase/schema.sql` in a Supabase project, copy `.env.example` to `.env.local` and fill it in.

## Check it

```bash
pnpm exec playwright install webkit chromium
pnpm check
```

## Add many cards at once

"Mehrere Karten einfügen" in the settings reads plain text. Cards are separated by a line with `---`:

```
Zitat: Und meine Seele spannte
Weit ihre Flügel aus,
Woher: Eichendorff, Mondnacht (1837)
Passt zu: Sehnsucht, Natur
Epoche: Romantik
---
Begriff: Alexandriner
Wissen: Sechshebiger Jambus
Zäsur in der Mitte
Epoche: Barock
```
