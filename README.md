# MCPVP.DE — Minecraft Rankings

A static Minecraft PvP community ranking board, branded MCPVP.DE.

## Features

- Add players with a region, optional Discord name, and tiers for each game mode.
- Browse overall and per-mode rankings, search players, remove players, and export as CSV.
- Overall ranking points are derived from tiers: HT1 = 10 points through LT5 = 1 point.
- With Supabase configured, all visitors share the same rankings. Before configuration, entries stay local to the browser.

## Enable shared rankings

1. Create a free Supabase project.
2. In the Supabase SQL Editor, run `supabase-setup.sql`.
3. In `config.js`, replace the project URL and publishable/anon key with the values from the Supabase project's API settings.
4. Publish the changed `config.js` file to this repository. Existing entries in your browser are copied to the shared table on first load.

The database policies intentionally let any visitor read, add, edit, or delete entries. Do not put a Supabase `service_role` or secret key in `config.js`.

## Run locally

Serve this folder with a static web server. The shared database still requires the Supabase setup above.
