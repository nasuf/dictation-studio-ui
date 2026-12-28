import assert from "node:assert/strict";
import test from "node:test";
import { aboutInYuan, localCurrency, money, nextPayment, offered, renewingSaving, shownOption, yearlySaving, type PayOption } from "./plans.ts";

const MONTH: PayOption[] = [
  { method: "subscription", currency: "USD", price: "4.99", recurring: "monthly" },
  { method: "card", currency: "USD", price: "6.99" },
  { method: "alipay", currency: "CNY", price: "39.00" },
  { method: "wechat", currency: "CNY", price: "39.00" },
];
const YEAR: PayOption[] = [
  { method: "subscription", currency: "USD", price: "32.00", recurring: "yearly" },
  { method: "card", currency: "USD", price: "45.00" },
  { method: "alipay", currency: "CNY", price: "239.00" },
];
const methods = (options: PayOption[]) => options.map((option) => option.method);

test("the time zone decides the currency", () => {
  assert.equal(localCurrency("Asia/Shanghai"), "CNY");
  assert.equal(localCurrency("Asia/Urumqi"), "CNY");
  for (const zone of ["Asia/Hong_Kong", "Asia/Taipei", "Asia/Tokyo", "Europe/Berlin", "America/New_York"]) {
    assert.equal(localCurrency(zone), "USD", zone);
  }
});

test("people in China can also subscribe in dollars; elsewhere yuan shows only when nothing else is open", () => {
  assert.deepEqual(methods(offered(MONTH, "CNY")), ["alipay", "wechat", "subscription", "card"]);
  assert.deepEqual(methods(offered(MONTH, "USD")), ["subscription", "card"]);
  const yuanOnly = MONTH.filter((option) => option.currency === "CNY");
  assert.deepEqual(methods(offered(yuanOnly, "USD")), ["alipay", "wechat"]);
  assert.deepEqual(offered([], "CNY"), []);
});

test("a card shows one price in the user's currency, or in the other one if that is all there is", () => {
  assert.equal(shownOption(MONTH, "CNY")?.price, "39.00");
  assert.equal(shownOption(MONTH, "USD")?.price, "4.99");
  assert.equal(shownOption(MONTH.slice(1), "USD")?.price, "6.99");
  assert.equal(shownOption(MONTH.slice(0, 2), "CNY")?.price, "4.99");
  assert.equal(shownOption([], "USD"), undefined);
});

test("a year is compared with twelve months paid the same way, never rounded up", () => {
  assert.equal(yearlySaving(shownOption(MONTH, "CNY"), shownOption(YEAR, "CNY")), 48);
  assert.equal(yearlySaving(shownOption(MONTH, "USD"), shownOption(YEAR, "USD")), 46);
  assert.equal(yearlySaving(MONTH[0], YEAR[1]), 0);
  assert.equal(yearlySaving(MONTH[2], YEAR[0]), 0);
  assert.equal(yearlySaving(undefined, YEAR[0]), 0);
});

test("a subscription is called cheaper only where it is, also when the other price is in yuan", () => {
  assert.equal(renewingSaving(MONTH[0], MONTH[1]), 28);
  assert.equal(renewingSaving(YEAR[0], YEAR[1]), 28);
  assert.equal(renewingSaving(MONTH[0], MONTH[2]), 14);
  assert.equal(renewingSaving(YEAR[0], YEAR[2]), 10);
  assert.equal(renewingSaving(MONTH[0], { ...MONTH[2], price: "33.00" }), 0);
  // An invite code's discount is for the first payment of a subscription only
  assert.equal(renewingSaving({ ...MONTH[0], price: "4.00", regularPrice: "4.99" }, { ...MONTH[1], price: "5.59", regularPrice: "6.99" }), 28);
  assert.deepEqual([aboutInYuan("4.99"), aboutInYuan("32.00")], [33, 214]);
});

test("amounts and dates", () => {
  assert.deepEqual([money("39.00", "CNY"), money("4.99", "USD"), money("191.20", "CNY")], ["¥39", "$4.99", "¥191.20"]);
  assert.equal(nextPayment("monthly", new Date(2027, 0, 31)).toDateString(), new Date(2027, 1, 28).toDateString());
  assert.equal(nextPayment("yearly", new Date(2028, 1, 29)).toDateString(), new Date(2029, 1, 28).toDateString());
});
