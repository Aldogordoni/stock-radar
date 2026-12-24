export type Kind = 'stock' | 'fund';
export type Market = 'US' | 'LSE' | 'EU';

export interface Holding {
  id: string;
  symbol: string;
  name: string;
  kind: Kind;
  market: Market;
  quantity: number;
  cost_gbp: number;
  last_price_gbp: number;
  last_price_at: string;
  note: string;
}

export type EventKind = 'results' | 'unlock' | 'rates' | 'data' | 'market' | 'tax';
export interface MarketEvent {
  id: string;
  day: string;
  time_text: string;
  title: string;
  detail: string;
  kind: EventKind;
  symbol: string | null;
  confirmed: boolean;
  source_name: string;
  source_url: string;
}

export interface Story {
  symbol: string;
  title: string;
  source: string;
  url: string;
  when: string;
  mood?: string;
}
export type NewsKind = 'News' | 'Results' | 'Rumour' | 'Opinion' | 'Official';
export type Tone = 'Positive' | 'Neutral' | 'Negative';
/** One story of the live feed */
export interface NewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  published_at: string;
  symbols: string[];
  names: Record<string, string>;
  topics: string[];
  kind: NewsKind;
  tone: Tone;
  general: boolean;
  added_at: string;
}
export interface SavedStory {
  news_id: string;
  title: string;
  url: string;
  source: string;
  published_at: string;
}
export interface RadarPick {
  symbol: string;
  name: string;
  title: string;
  theme: string;
  kind: string;
  url: string;
  mood?: string;
}
export interface Scan {
  id: string;
  at: string;
  headline: string;
  news: Story[];
  radar: RadarPick[];
}

export interface Alert {
  id: string;
  symbol: string;
  direction: 'above' | 'below';
  price_gbp: number;
}
export interface Watch {
  symbol: string;
  name: string;
}
export interface Member {
  user_id: string;
  email: string;
  role: 'member' | 'admin';
  isa_paid: number;
}

/** One row of the market function's overview */
export interface LiveRow {
  symbol: string;
  price: number | null;
  currency: 'USD' | 'GBP';
  change: number | null;
  at: number | null;
  vol: number | null;
  beta?: number | null;
  high?: number | null;
  low?: number | null;
  next?: { day: string; hour: string; eps: number | null } | null;
}
export interface Overview {
  live: boolean;
  london: boolean;
  fx: number | null;
  rows: LiveRow[];
}
export interface Rating {
  period: string;
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
}
export interface Detail {
  live: boolean;
  ratings: Rating[];
  history: { period: string; actual: number | null; estimate: number | null }[];
}

/** A holding with everything worked out */
export interface Position {
  holding: Holding;
  price: number;
  value: number;
  gain: number;
  gainPct: number;
  weight: number;
  change: number | null;
  priceAt: number;
  live: boolean;
  /** How much it moves in a year, 0.45 is 45% */
  vol: number;
  volMeasured: boolean;
  beta: number;
  high: number | null;
  low: number | null;
  next: MarketEvent | null;
}
