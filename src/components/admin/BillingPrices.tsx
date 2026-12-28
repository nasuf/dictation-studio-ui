import { useCallback, useEffect, useState } from "react";
import { InputNumber, Modal, Spin, message } from "antd";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { aboutInYuan, money, renewingSaving, type Currency } from "@/utils/plans";
import type { AdminPrice, AdminPrices } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";

const LISTS = ["CNY", "USD", "USD_RENEWING"] as const;
const PLANS = [["Premium", "pricesMembership"], ["AI", "pricesAiPack"]] as const;
const DURATIONS = [30, 365, 36500];
const currencyOf = (list: AdminPrice["list"]): Currency => (list === "CNY" ? "CNY" : "USD");

/** Every price, each changed on its own. For new orders only: subscriptions keep the price they were made with. */
export default function PricesTab({ reloadKey }: { reloadKey: number }) {
  const { t } = useTranslation();
  const [data, setData] = useState<AdminPrices | null>(null);
  const [editing, setEditing] = useState<AdminPrice | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [offerPrice, setOfferPrice] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    api
      .getAdminPrices()
      .then((response) => setData(response.data))
      .catch(() => message.error(t("billingLoadFailed")));
  }, [t]);
  useEffect(load, [load, reloadKey]);

  if (!data) return <Spin className="block py-10 text-center" />;

  const find = (list: AdminPrice["list"], plan: string, duration: number) =>
    data.prices.find((item) => item.list === list && item.plan === plan && item.duration === duration);
  const offerEnds = formatTimestamp(data.offerEndsAt - 1, "date");
  const offerOn = Date.now() < data.offerEndsAt;

  const edit = (item: AdminPrice) => {
    setEditing(item);
    setPrice(Number(item.price));
    setOfferPrice(item.offerPrice ? Number(item.offerPrice) : null);
  };
  const isLifetime = editing?.duration === 36500;
  const valid = price !== null && price >= 1 && (!isLifetime || (offerPrice !== null && offerPrice >= 1 && offerPrice <= price));
  const changed = editing && (price !== Number(editing.price) || (isLifetime && offerPrice !== Number(editing.offerPrice)));
  const save = async () => {
    const { list, plan, duration } = editing!;
    setSaving(true);
    try {
      const response = await api.setPrice({
        list, plan, duration, price: price!.toFixed(2), ...(isLifetime ? { offerPrice: offerPrice!.toFixed(2) } : {}),
      });
      setData(response.data);
      setEditing(null);
      message.success(t("methodSaved"));
    } catch (error) {
      console.error("Error changing a price:", error);
      const detail = (error as { response?: { data?: { error?: string } } }).response?.data?.error;
      message.error(detail || t("billingLoadFailed"));
    } finally {
      setSaving(false);
    }
  };

  // How a subscription's price compares with paying once, in dollars and for people in China in yuan
  const comparison = (plan: string, duration: number, dollars: string) => {
    const renewing = { method: "subscription", currency: "USD", price: dollars } as const;
    const percent = renewingSaving(renewing, { method: "card", currency: "USD", price: find("USD", plan, duration)!.price });
    const yuan = find("CNY", plan, duration)!.price;
    return {
      percent,
      warning: renewingSaving(renewing, { method: "alipay", currency: "CNY", price: yuan }) > 0
        ? undefined
        : t("pricesWarnYuan", { about: money(aboutInYuan(dollars), "CNY"), once: money(yuan, "CNY") }),
    };
  };
  const saves = (percent: number) => (percent > 0 ? t("pricesSaves", { percent }) : t("pricesNoSaving"));

  const cell = (item: AdminPrice | undefined) => {
    if (!item) return <span className="text-gray-400">–</span>;
    const show = (amount: string) => money(amount, currencyOf(item.list));
    const offer = offerOn && item.offerPrice && item.offerPrice !== item.price ? item.offerPrice : null;
    const compared = item.list === "USD_RENEWING" ? comparison(item.plan, item.duration, item.price) : null;
    return (
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold tabular-nums text-gray-900 dark:text-white">{show(offer ?? item.price)}</p>
          {offer && <p className="text-xs text-gray-600 dark:text-gray-300">{t("pricesThen", { price: show(item.price) })}</p>}
          {compared && <p className="text-xs text-gray-600 dark:text-gray-300">{saves(compared.percent)}</p>}
          {compared?.warning && <p className="text-xs text-amber-700 dark:text-amber-300">{compared.warning}</p>}
          {item.updatedAt && (
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {t("pricesWas", {
                actor: item.updatedBy,
                time: formatTimestamp(item.updatedAt, "datetime"),
                price: item.defaultOfferPrice ? `${show(item.defaultOfferPrice)} / ${show(item.defaultPrice)}` : show(item.defaultPrice),
              })}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => edit(item)}
          aria-label={`${t("pricesEdit")}: ${t(`pricesList_${item.list}`)}, ${t(`pricesDays_${item.duration}`)}`}
          className="shrink-0 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-300"
        >
          {t("pricesEdit")}
        </button>
      </div>
    );
  };

  const field = (label: string, value: number | null, onChange: (value: number | null) => void) => (
    <label className="block text-sm text-gray-700 dark:text-gray-200">
      {label} ({editing && currencyOf(editing.list) === "CNY" ? "¥" : "$"})
      <InputNumber
        className="!mt-1 !flex !w-full"
        size="large"
        min={1}
        max={9999}
        precision={2}
        value={value}
        onChange={onChange}
      />
    </label>
  );
  const preview = editing?.list === "USD_RENEWING" && price ? comparison(editing.plan, editing.duration, String(price)) : null;

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm leading-6 text-gray-600 dark:text-gray-300">
        {t("pricesHint")} {offerOn && t("pricesOffer", { date: offerEnds })}
      </p>
      {PLANS.map(([plan, title]) => (
        <section key={plan}>
          <h3 className="mb-2 font-semibold text-gray-900 dark:text-white">{t(title)}</h3>
          <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-white/10">
            <table className="w-full min-w-[720px] table-fixed text-left text-sm">
              <thead className="bg-gray-50 text-gray-700 dark:bg-white/5 dark:text-gray-200">
                <tr>
                  <th scope="col" className="w-36 px-4 py-2.5 font-medium">{t("pricesPeriod")}</th>
                  {LISTS.map((list) => <th key={list} scope="col" className="px-4 py-2.5 font-medium">{t(`pricesList_${list}`)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-white/10">
                {DURATIONS.map((duration) => (
                  <tr key={duration} className="align-top">
                    <th scope="row" className="px-4 py-3 font-medium text-gray-700 dark:text-gray-200">{t(`pricesDays_${duration}`)}</th>
                    {LISTS.map((list) => <td key={list} className="px-4 py-3">{cell(find(list, plan, duration))}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <Modal
        open={editing !== null}
        title={editing && `${t(editing.plan === "AI" ? "pricesAiPack" : "pricesMembership")} · ${t(`pricesDays_${editing.duration}`)}`}
        okText={t("pricesSave")}
        cancelText={t("cancel")}
        okButtonProps={{ disabled: !valid || !changed }}
        confirmLoading={saving}
        onOk={save}
        onCancel={() => !saving && setEditing(null)}
        centered
        width={440}
      >
        {editing && (
          <div className="space-y-4 py-2">
            <p className="text-sm text-gray-600 dark:text-gray-300">{t(`pricesList_${editing.list}`)}</p>
            {isLifetime && field(t("pricesOfferPrice", { date: offerEnds }), offerPrice, setOfferPrice)}
            {field(t(isLifetime ? "pricesRegular" : "pricesNow"), price, setPrice)}
            {changed && valid && !isLifetime && (
              <p className="font-semibold tabular-nums text-gray-900 dark:text-white">
                {t("pricesFromTo", { from: money(editing.price, currencyOf(editing.list)), to: money(price, currencyOf(editing.list)) })}
              </p>
            )}
            {preview && <p className="text-sm text-gray-700 dark:text-gray-200">{saves(preview.percent)}</p>}
            {preview?.warning && <p className="text-sm text-amber-700 dark:text-amber-300">{preview.warning}</p>}
            <p className="text-sm leading-6 text-gray-600 dark:text-gray-300">{t("pricesHint")}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
