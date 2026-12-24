# Stock Radar

A live news feed for the shares you own, with the dates that could move them and how far they usually swing. Information, not financial advice.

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

Without an account, open `/demo` for a sample portfolio.

## Backend

`supabase/migrations` holds the schema and `supabase/functions` the three server functions:

- `news` collects the feed. The database calls it every 15 minutes, and `news/rules.ts` sorts the stories
- `market` fetches and caches prices, swings, ratings and results dates
- `accounts` handles invites and joining

Their settings are secrets in Supabase, never in this repository:

| Secret | Needed | For |
| --- | --- | --- |
| `FINNHUB_KEY` | No | US prices, swings, ratings, results dates, more news |
| `ALPHAVANTAGE_KEY` | No | Daily prices of London funds |

The project address and publishable key in `src/app/core/api.ts` are public by design. Row security decides who can read what.

## Where things are

- `core/feed.ts`, `core/talked.ts` and `pages/news.ts`: the feed
- `core/outlook.ts`: the range maths, with its assumptions
- `core/trading212.ts`: import of a Trading 212 history file
- `public/data/events.json`: general dates for 2027, each with its source
