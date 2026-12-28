// What the plans page shows of GET /payment/plans: one currency, by where the user is, and one price per plan.
export type Currency = "CNY" | "USD";
export type PayMethod = "alipay" | "wechat" | "card" | "subscription";

export interface PayOption {
  method: PayMethod;
  currency: Currency;
  // Before tax in USD. With an invite code, the first payment
  price: string;
  // Only for method "subscription"
  recurring?: "monthly" | "yearly";
  // Before the invite code's discount (e.g. "0.80")
  regularPrice?: string;
  discount?: string;
  // A lifetime plan at its offer price: until when (ms), and the price after that
  endsAt?: number;
  priceAfter?: string;
}

export interface SalePlan {
  plan: string; // Premium, or AI for the AI pack
  duration: number;
  lifetime: boolean;
  // Every way to pay that is open; none when it can't be bought at the moment
  options: PayOption[];
}

// By time zone: many people in China reach the site through a proxy, so their address says nothing, and many
// use it in English
const CHINA_ZONES = ["Asia/Shanghai", "Asia/Urumqi", "Asia/Chongqing", "Asia/Chungking", "Asia/Harbin", "Asia/Kashgar", "PRC"];
export const localCurrency = (zone = Intl.DateTimeFormat().resolvedOptions().timeZone): Currency =>
  CHINA_ZONES.includes(zone) ? "CNY" : "USD";

export const money = (amount: string | number, currency: Currency) => {
  const value = Number(amount);
  return `${currency === "CNY" ? "¥" : "$"}${Number.isInteger(value) ? value : value.toFixed(2)}`;
};

/** The ways to pay to offer. In China all of them, yuan first; elsewhere those in dollars, unless there are none. */
export function offered(options: PayOption[], currency: Currency): PayOption[] {
  const own = options.filter((option) => option.currency === currency);
  if (currency === "USD") return own.length ? own : options;
  return [...own, ...options.filter((option) => option.currency !== currency)];
}

/** The one whose price a plan's card shows: a subscription where there is one in that currency, else the first. */
export function shownOption(options: PayOption[], currency: Currency): PayOption | undefined {
  const [first, ...rest] = offered(options, currency);
  return first && ([first, ...rest].find((option) => option.recurring && option.currency === first.currency) ?? first);
}

/** How much less a year costs than twelve months paid the same way, in whole percent; 0 if that can't be said. */
export function yearlySaving(month: PayOption | undefined, year: PayOption | undefined): number {
  if (!month || !year || month.currency !== year.currency || !month.recurring !== !year.recurring) return 0;
  const [monthly, yearly] = [month, year].map((option) => Number(option.regularPrice ?? option.price));
  return Math.max(0, Math.floor((1 - yearly / (monthly * 12)) * 100));
}

// Only to say what a subscription, which is charged in dollars, is about in yuan. Checked on 2026-12-28: 6.69
const CNY_PER_USD = 6.7;
export const aboutInYuan = (dollars: string | number) => Math.round(Number(dollars) * CNY_PER_USD);

/** How much less one period of the subscription costs than paying it once, in whole percent. 0 if it doesn't. */
export function renewingSaving(renewing: PayOption, once: PayOption): number {
  const dollars = Number(renewing.regularPrice ?? renewing.price);
  const price = renewing.currency === once.currency ? dollars : dollars * CNY_PER_USD;
  return Math.max(0, Math.floor((1 - price / Number(once.regularPrice ?? once.price)) * 100));
}

/** The day a subscription bought today is charged next: the same day of the month, or the month's last. */
export function nextPayment(period: "monthly" | "yearly", now = new Date()): Date {
  const next = new Date(now.getFullYear(), now.getMonth() + (period === "monthly" ? 1 : 12), 1);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(now.getDate(), lastDay));
  return next;
}
