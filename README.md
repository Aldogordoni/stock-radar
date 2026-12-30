# Stock Radar

Market news from more than 20 outlets, grouped by event and explained: what happened, why it matters and which shares it touches. Tech first, all sectors covered. Information, not financial advice.

**Live site:** https://aldogordoni.github.io/stock-radar/

- **App:** Angular 22, standalone components, signals, lazy routes, installable
- **Backend:** Supabase. Row security keeps each portfolio private, and accounts need an invite from the admin
- **Market data:** Finnhub for US shares, optionally Alpha Vantage for London funds, European Central Bank rates through Frankfurter

## Run it

```sh
npm ci
npm start        # http://localhost:4200
npm test
```

The Today and Live pages are open to everybody. Without an account, open `/demo` to try the rest with sample shares.

## Backend

`supabase/migrations` holds the schema and `supabase/functions` the three server functions:

- `news` collects the feed. The database calls it every 10 minutes. `news/rules.ts` sorts the stories and `news/events.ts` puts those on one event together. A plain GET returns the latest analysis and headlines, with nothing personal in it
  It also sends the notifications: `important.ts` decides, `notify.ts` applies each person’s settings, `push.ts` encrypts and signs. The key pair is made by the function itself and stays in the database
- `market` fetches and caches prices, swings, ratings and results dates
- `accounts` handles invites and joining

Their settings are secrets in Supabase, never in this repository:

| Secret | Needed | For |
| --- | --- | --- |
| `FINNHUB_KEY` | No | US prices, swings, ratings, results dates, more news |
| `ALPHAVANTAGE_KEY` | No | Daily prices of London funds |

The project address and publishable key in `src/app/core/api.ts` are public by design. Row security decides who can read what.

## Where things are

- `pages/today.ts`: the analysis, what is being covered right now and stocks to look out for. The written analysis is a row in the `analyses` table (shape: `Analysis` in `core/models.ts`)
- `core/feed.ts`, `pages/live.ts` and `pages/shares.ts`: the full feed, and the news per share
- `core/outlook.ts`: the range maths, with its assumptions
- `core/trading212.ts`: import of a Trading 212 history file
- `public/data/events.json`: general dates for 2027, each with its source
