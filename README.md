# Stock Radar

How far a portfolio usually swings, the dates that could move it, and the news behind it. Information, not financial advice.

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

`supabase/migrations` holds the schema and `supabase/functions` the two server functions:

- `market` fetches and caches prices, swings, ratings, results dates and news
- `accounts` handles invites and joining

Their settings are secrets in Supabase, never in this repository:

| Secret | Needed | For |
| --- | --- | --- |
| `FINNHUB_KEY` | Yes | US prices, swings, ratings, results dates, news |
| `ALPHAVANTAGE_KEY` | No | Daily prices of London funds |

The project address and publishable key in `src/app/core/api.ts` are public by design. Row security decides who can read what.

## Where things are

- `core/outlook.ts`: the range maths, with its assumptions
- `core/trading212.ts`: import of a Trading 212 history file
- `public/data/events.json`: general dates for 2027, each with its source
