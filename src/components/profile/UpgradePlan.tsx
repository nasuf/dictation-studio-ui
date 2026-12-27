import React, { useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
  CheckIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { RootState } from "@/redux/store";
import { useDispatch, useSelector } from "react-redux";
import {
  FREE_PLAN_CARD,
  PRODUCT_CARDS,
  USER_KEY,
  USER_PLAN,
} from "@/utils/const";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "@/api/api";
import { message } from "antd";
import { useNavigate } from "react-router-dom";
import { setIsLoginModalVisible, setUser } from "@/redux/userSlice";
import { PlanProps, WaffoProducts, WaffoSubscription, ZPayOrderStatus, ZPayProduct } from "@/utils/type";
import { Modal, Button, Form, Input, Table } from "antd";
import {
  ExclamationCircleOutlined,
  LoadingOutlined,
  CreditCardOutlined,
  KeyOutlined,
  CrownOutlined,
} from "@ant-design/icons";
import { ScrollableContainer } from "@/components/dictation/video/Widget";
import { useFitToHeight } from "@/hooks/useFitToHeight";
import { formatTimestamp } from "../../utils/util";
import { discountParams } from "@/utils/invite";
import { ApplyInviteCode } from "@/components/profile/InviteCard";
import PackPreview from "./PackPreview";
import Subscriptions from "./Subscriptions";
import Checkout, { type CheckoutPlan } from "./Checkout";
import { usePayment } from "@/hooks/usePayment";
import { packLimits, type PackAccess } from "@/utils/pack";
import { sitePage } from "@/utils/sitePages";

// The tags on a card's top edge: the user's current plan, a limited-time offer. Same pill, own colour.
const TAG_COLORS = {
  current: "from-green-500 to-emerald-600 shadow-green-500/30",
  promo: "from-rose-500 to-orange-500 shadow-rose-500/30",
};

const CardTags: React.FC<{ current?: boolean; promo?: boolean; className?: string }> = ({
  current,
  promo,
  className = "",
}) => {
  const { t } = useTranslation();
  if (!current && !promo) return null;
  const tag = (kind: keyof typeof TAG_COLORS, label: string) => (
    <span
      className={`px-3 py-1 rounded-full text-xs font-medium leading-none text-white shadow-md
                  bg-gradient-to-r ${TAG_COLORS[kind]}`}
    >
      {label}
    </span>
  );
  return (
    <div className={`absolute right-4 flex gap-1.5 ${className}`}>
      {current && tag("current", t("current"))}
      {promo && tag("promo", t("limitedTimeOffer"))}
    </div>
  );
};

// Lifetime plans and lifetime AI end a century out (see entitlements.is_lifetime on the server)
const LIFETIME_AFTER_MS = 365 * 50 * 86400000;
const SYMBOLS = { CNY: "¥", USD: "$" };
const formatExpiry = (time: number, t: (key: string) => string, format: "date" | "datetime" = "date") =>
  time > Date.now() + LIFETIME_AFTER_MS ? t("permanentValid") : formatTimestamp(time, format);

// endsAt is the first moment the offer price is gone, so the last day is the one before
const PromoEnds: React.FC<{ endsAt: number; priceAfter?: string; className?: string }> = ({
  endsAt,
  priceAfter,
  className = "",
}) => {
  const { t } = useTranslation();
  return (
    <div className={`${className} text-sm text-rose-600 dark:text-rose-400`}>
      <Trans
        i18nKey="promoEndsOn"
        values={{ date: formatTimestamp(endsAt - 1, "date") }}
        components={{ d: <span className="whitespace-nowrap" /> }}
      />
      {priceAfter !== undefined && (
        <div className="text-gray-500 dark:text-gray-400">{t("promoPriceAfter", { price: priceAfter })}</div>
      )}
    </div>
  );
};

type CurrentPlan = Pick<NonNullable<PlanProps["currentPlan"]>, "name" | "isRecurring" | "nextPaymentTime"> & {
  expireTime?: number | null;
};
type CardProps = Omit<PlanProps, "currentPlan"> & {
  currentPlan?: CurrentPlan | null;
  limits: ReturnType<typeof packLimits>;
};

const PlanCard: React.FC<CardProps> = ({
  limits,
  id,
  title,
  price,
  duration,
  features,
  regularPrice,
  discount,
  promoEndsAt,
  priceAfter,
  perMonth,
  currency = "CNY",
  recurring,
  unavailable,
  purchasable,
  isCurrent,
  toBeCanceled,
  currentPlan,
  onCancelSubscription,
  onSelect,
  onCancel,
}) => {
  const [isConfirmModalVisible, setIsConfirmModalVisible] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const { t } = useTranslation();
  const mounted = useRef(true);
  const symbol = SYMBOLS[currency];

  useEffect(() => {
    return () => {
      mounted.current = false;
    };
  }, []);

  const handleCancelSubscriptionClick = () => {
    setIsConfirmModalVisible(true);
  };

  const handleConfirmCancel = async () => {
    setIsCancelling(true);
    try {
      await onCancelSubscription();
      setIsConfirmModalVisible(false);
    } catch (error) {
      console.error("Error cancelling subscription:", error);
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div
      className={`
        relative h-full flex flex-col rounded-2xl p-3.5 xl:p-5 [@media(max-height:900px)]:!py-3
        dark:bg-gray-800 bg-white
        border-2 border-transparent
        transition-all duration-300
        hover:border-green-500 dark:hover:border-orange-500
        hover:shadow-xl
      `}
    >
      <CardTags current={isCurrent} promo={promoEndsAt !== undefined} className="-top-2.5" />

      <h3 className="text-xl font-bold text-center mb-3 [@media(max-height:900px)]:mb-2 dark:text-white">
        {t(title)}
      </h3>

      <div className="text-center min-h-[84px] mb-4 [@media(max-height:900px)]:mb-2">
        <div className="flex items-baseline justify-center">
          <span className="text-xl font-semibold dark:text-white">{symbol}</span>
          <span className="text-3xl xl:text-4xl font-bold mx-1 dark:text-white">
            {price}
          </span>
          <span className="text-sm whitespace-nowrap text-gray-500 dark:text-gray-400">
            {t(duration)}
          </span>
        </div>
        {regularPrice !== undefined && (
          <div className="mt-1 text-sm text-orange-600 dark:text-orange-400">
            <span className="line-through text-gray-400 mr-2">{symbol}{regularPrice}</span>
            {discount && t("inviteDiscountTag", discountParams(discount))}
          </div>
        )}
        {promoEndsAt !== undefined && (
          <PromoEnds
            endsAt={promoEndsAt}
            priceAfter={priceAfter === undefined ? undefined : `${symbol}${priceAfter}`}
            className="mt-1"
          />
        )}
        {perMonth !== undefined && (
          <div className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("perMonthPrice", { price: `${symbol}${perMonth}` })}
            {recurring && !discount && ` · ${t("autoRenew")}`}
          </div>
        )}
        {recurring && (discount || perMonth === undefined) && (
          <div className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {discount && regularPrice !== undefined
              ? t("firstPaymentThen", { price: `${symbol}${regularPrice}` })
              : t("autoRenewDescription")}
          </div>
        )}

        {isCurrent &&
          (currentPlan?.nextPaymentTime || currentPlan?.expireTime) && (
            <div className="mt-3 flex items-center justify-center text-sm">
              <div
                className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300
                          bg-gray-100 dark:bg-gray-700/50 rounded-full px-3 py-1.5"
              >
                <svg
                  className="w-4 h-4 text-orange-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
                <span className="text-xs">
                  {currentPlan?.nextPaymentTime
                    ? t("nextPayment")
                    : t("expireTime")}
                  :
                </span>
                <span className="font-medium text-xs">
                  {formatExpiry(currentPlan.nextPaymentTime || currentPlan.expireTime!, t)}
                </span>
              </div>
            </div>
          )}
      </div>

      <div className="flex-grow space-y-2 mb-5 [@media(max-height:900px)]:space-y-1 [@media(max-height:900px)]:mb-3">
        {features.map((feature, index) => (
          <div key={index} className="flex items-start space-x-2.5">
            {feature.included ? (
              <CheckIcon className="h-5 w-5 text-green-500 dark:text-orange-500 flex-shrink-0 mt-0.5" />
            ) : (
              <XMarkIcon className="h-5 w-5 text-gray-400 flex-shrink-0 mt-0.5" />
            )}
            <span
              className={`
              text-sm
              ${
                feature.included
                  ? "text-gray-900 dark:text-gray-100"
                  : "text-gray-500 dark:text-gray-400"
              }
            `}
            >
              {t(feature.feature, limits)}
            </span>
          </div>
        ))}
      </div>

      {unavailable && !toBeCanceled && (
        <p className="rounded-xl bg-gray-100 px-3 py-2.5 text-center text-sm text-gray-600 dark:bg-gray-700/60 dark:text-gray-300">
          {unavailable}
        </p>
      )}
      {/* For paid plans, show select button when not current or free user */}
      {id !== USER_PLAN.FREE &&
        !unavailable &&
        !toBeCanceled &&
        (purchasable ||
          !isCurrent ||
          (isCurrent && currentPlan?.expireTime) ||
          currentPlan?.name === USER_PLAN.FREE) && (
          <button
            onClick={onSelect}
            disabled={
              !purchasable &&
              currentPlan !== undefined &&
              (!isCurrent || (isCurrent && currentPlan?.expireTime !== null)) &&
              currentPlan?.name !== USER_PLAN.FREE
            }
            className={`
              w-full py-3 [@media(max-height:900px)]:py-2.5 px-4 rounded-xl font-semibold text-center
              transition-all duration-300
              ${
                !purchasable &&
                currentPlan !== undefined &&
                (!isCurrent ||
                  (isCurrent && currentPlan?.expireTime !== null)) &&
                currentPlan?.name !== USER_PLAN.FREE
                  ? "bg-gray-200 text-gray-500 cursor-not-allowed dark:bg-gray-700 dark:text-gray-500"
                  : "text-white bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 shadow-md hover:shadow-lg dark:from-orange-500 dark:to-orange-600 dark:hover:from-orange-600 dark:hover:to-orange-700"
              }
              mx-auto block
            `}
          >
            {t("selectPlan")}
          </button>
        )}

      {isCurrent &&
        !currentPlan?.expireTime &&
        currentPlan?.name !== USER_PLAN.FREE && (
          <button
            onClick={handleCancelSubscriptionClick}
            className="w-full py-4 px-6 rounded-xl font-semibold text-center
            text-white bg-orange-500 hover:bg-orange-600
            dark:bg-red-600 dark:hover:bg-red-700
            transition-all duration-300 min-w-[200px] mx-auto block"
          >
            {t("cancelSubscription")}
          </button>
        )}
      {toBeCanceled && (
        <button
          onClick={onCancel}
          className="w-full py-4 px-6 rounded-xl font-semibold text-center
            text-gray-700 bg-gray-200 hover:bg-gray-300
            dark:text-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600
            transition-all duration-300 min-w-[200px] mx-auto block"
        >
          {t("cancel")}
        </button>
      )}

      <Modal
        title={
          <div className="flex items-center gap-2 text-red-500 dark:text-red-400">
            <ExclamationCircleOutlined className="text-xl" />
            <span>{t("cancelSubscriptionConfirm")}</span>
          </div>
        }
        open={isConfirmModalVisible}
        onCancel={() => !isCancelling && setIsConfirmModalVisible(false)}
        footer={[
          <Button
            key="cancel"
            onClick={() => setIsConfirmModalVisible(false)}
            disabled={isCancelling}
            className="dark:bg-gray-700 dark:text-white dark:border-gray-600 dark:hover:bg-gray-600"
          >
            {t("cancel")}
          </Button>,
          <Button
            key="confirm"
            type="primary"
            danger
            onClick={handleConfirmCancel}
            loading={isCancelling}
            icon={isCancelling ? <LoadingOutlined /> : null}
            className="bg-red-500 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700"
          >
            {isCancelling ? t("cancelling") : t("confirm")}
          </Button>,
        ]}
        className="dark:bg-gray-800"
        maskClosable={!isCancelling}
        closable={!isCancelling}
        width={480}
        centered
      >
        <div className="py-4">
          <div className="mb-6">
            <p className="text-gray-700 dark:text-gray-300 text-base mb-4">
              {t("cancelSubscriptionWarning")}
            </p>
            <div className="space-y-4 bg-gray-50 dark:bg-gray-700 p-4 rounded-lg">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center">
                  <span className="text-gray-600 dark:text-gray-300 text-sm">
                    1
                  </span>
                </div>
                <p className="text-gray-600 dark:text-gray-300 text-sm">
                  {t("cancelSubscriptionWarning1")}
                </p>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center">
                  <span className="text-gray-600 dark:text-gray-300 text-sm">
                    2
                  </span>
                </div>
                <p className="text-gray-600 dark:text-gray-300 text-sm">
                  {t("cancelSubscriptionWarning2")}
                </p>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-gray-200 dark:bg-gray-600 flex items-center justify-center">
                  <span className="text-gray-600 dark:text-gray-300 text-sm">
                    3
                  </span>
                </div>
                <p className="text-gray-600 dark:text-gray-300 text-sm">
                  {t("cancelSubscriptionWarning3")}
                </p>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

// A shared link is useful before login. Only mount the account-specific payment
// flow once an identity exists, and clear its state on an account switch.
export const UpgradePlan: React.FC = () => {
  const user = useSelector((state: RootState) => state.user.userInfo);
  const dispatch = useDispatch();
  const { t, i18n } = useTranslation();
  if (user) return <MemberPlans key={user.email} />;
  return (
    <div className="h-full overflow-y-auto custom-scrollbar px-4">
      <section className="max-w-3xl mx-auto py-8 space-y-5 text-slate-900 dark:text-slate-100">
        <header className="text-center space-y-2">
          <h2 className="text-2xl font-bold">{t("packGuestTitle")}</h2>
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{t("packGuestAccess")}</p>
        </header>
        <PackPreview limits={packLimits()} />
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 rounded-2xl glass p-5">
          {["Stage", "Preview", "Vocabulary", "Compare", "Combined", "Practice"].map((feature) => (
            <div key={feature}>
              <dt className="font-semibold">{t("pack" + feature + "Title")}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {t("pack" + feature + "Text")}
              </dd>
            </div>
          ))}
        </dl>
        <div className="text-center space-y-3">
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">{t("packEarlyReview")}</p>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("packReportRules")}</p>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("packReviewRules", packLimits())}</p>
          <button type="button" className="glass-btn glass-btn-accent !px-6 !py-2.5"
            onClick={() => dispatch(setIsLoginModalVisible(true))}>
            {t("packGuestSignIn")}
          </button>
          <p className="text-sm">
            <a href={sitePage("/pricing", i18n.language)} className="text-indigo-700 underline underline-offset-4 dark:text-indigo-300">
              {t("seePricing")}
            </a>
          </p>
          <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">{t("packAvailability")}</p>
        </div>
      </section>
    </div>
  );
};

const MemberPlans: React.FC = () => {
  const { t, i18n } = useTranslation();
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [currentPlan, setCurrentPlan] = useState<CurrentPlan | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyForm] = Form.useForm();
  const [activeTab, setActiveTab] = useState("plans");
  const [paymentHistory, setPaymentHistory] = useState<ZPayOrderStatus[]>([]);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [products, setProducts] = useState<ZPayProduct[]>([]);
  // Lifetime members are sold AI only; null until the products load
  const [isLifetime, setIsLifetime] = useState<boolean | null>(null);
  const [access, setAccess] = useState<PackAccess | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<CheckoutPlan | null>(null);
  const [paidUserInfo, setPaidUserInfo] = useState<ZPayOrderStatus["userInfo"] | null>(null);
  const [waffo, setWaffo] = useState<WaffoProducts | null>(null);
  const [subscriptions, setSubscriptions] = useState<WaffoSubscription[]>([]);
  // Alipay is for people in China; everyone else pays in USD, once that is on for them
  // (the language may still change after this mounts, when the login brings the user's own)
  const [chosenCurrency, setChosenCurrency] = useState<"CNY" | "USD" | null>(null);
  const currency = waffo ? chosenCurrency ?? (i18n.language === "zh" ? "CNY" : "USD") : "CNY";
  const [productsFailed, setProductsFailed] = useState(false);
  const aiPackExpireTime = access?.aiPackExpireTime;
  const limits = packLimits(access);
  // An invite code can still be applied to this account (nothing bound, nothing paid)
  const [canApplyInvite, setCanApplyInvite] = useState(false);
  // Keep longer translated lists readable on shorter screens.
  const pageFit = useFitToHeight(0.9);

  const loadProducts = () => {
    // Payment in USD is an extra: without it the plans show as usual
    api
      .getWaffoProducts()
      .then((response) => {
        setWaffo(response.data.enabled ? response.data : null);
        setSubscriptions(response.data.subscriptions ?? []);
      })
      .catch(() => setWaffo(null));
    return api
      .getZPayProducts()
      .then((response) => {
        setProductsFailed(false);
        setProducts(response.data.products);
        setIsLifetime(Boolean(response.data.lifetime));
      })
      .catch((error) => {
        console.error("Error loading plans:", error);
        setProductsFailed(true);
      });
  };

  const loadAccess = () =>
    api
      .getAiAccess()
      .then((response) => setAccess(response.data))
      .catch((error) => console.error("Error loading AI access:", error));

  useEffect(() => {
    loadProducts();
    api
      .getInvite()
      .then((response) => setCanApplyInvite(response.data.canApply))
      .catch((error) => console.error("Error loading the invite code:", error));
    loadAccess();
  }, []);

  // Cards are keyed `${plan}:${duration}`; lifetime members are only sold the AI pack, so no Free card
  const shownProducts = currency === "USD" ? waffo!.products : products;
  const productCards: PlanProps[] = shownProducts.map((product) => {
    const key = `${product.plan}:${product.duration}`;
    const renewing = product.recurring && subscriptions.find((s) => s.plan === product.plan && s.status !== "canceling");
    const card = PRODUCT_CARDS[key] || { title: product.plan, duration: "", features: [] };
    return {
      id: key,
      title: card.title,
      price: Number(product.price),
      regularPrice: product.regularPrice ? Number(product.regularPrice) : undefined,
      discount: product.discount,
      promoEndsAt: product.endsAt,
      priceAfter: product.priceAfter ? Number(product.priceAfter) : undefined,
      perMonth: product.duration !== 365
        ? undefined
        : currency === "USD"
        ? (Number(product.regularPrice ?? product.price) / 12).toFixed(2)
        : Math.round(Number(product.price) / (product.duration / 30)),
      currency,
      recurring: Boolean(product.recurring),
      unavailable: renewing
        ? t(renewing.duration === product.duration ? "subscriptionCurrent" : "subscriptionSwitch")
        : undefined,
      duration: card.duration,
      features: card.features.map((feature) => ({ feature, included: true })),
      purchasable: true,
      onSelect: () => {},
      onCancel: () => {},
      onCancelSubscription: () => {},
    };
  });
  const planCards: Omit<PlanProps, "onSelect" | "onCancel" | "onCancelSubscription">[] =
    isLifetime === null ? [] : isLifetime ? productCards : [{ ...FREE_PLAN_CARD, currency }, ...productCards];

  // The additional AI pack never changes the member's existing lifetime dictation access.
  const lifetimeStatus = isLifetime && products.length > 0 && access && (
    <div className="mt-1 text-sm text-amber-800 dark:text-amber-300">
      {aiPackExpireTime && aiPackExpireTime > Date.now()
        ? t("lifetimeAiUntil", { date: formatExpiry(aiPackExpireTime, t) })
        : !access.full && t("lifetimeAiNone")}
    </div>
  );
  // An invite code discounts every price of the first payment; without one, it can still be applied here
  const inviteDiscount = products.find((product) => product.discount)?.discount;
  const inviteBanner = inviteDiscount ? (
    <div className="max-w-3xl mx-auto mt-4 [@media(max-height:900px)]:mt-2 mb-2 rounded-2xl px-5 py-3 text-sm bg-indigo-50 border border-indigo-200/70 text-indigo-700 dark:bg-indigo-900/20 dark:border-indigo-700/40 dark:text-indigo-200">
      {t("inviteUpgradeBanner", discountParams(inviteDiscount))}
    </div>
  ) : (
    canApplyInvite &&
    products.length > 0 && (
      <div className="max-w-3xl mx-auto mt-4 [@media(max-height:900px)]:mt-2 mb-2 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-2xl px-5 py-3 bg-white/60 border border-gray-200/70 dark:bg-white/[0.04] dark:border-white/10">
        <span className="text-sm font-medium text-gray-700 dark:text-gray-200 whitespace-nowrap">{t("inviteHaveCode")}</span>
        <ApplyInviteCode
          className="flex-1 max-w-sm"
          onApplied={() => {
            setCanApplyInvite(false);
            loadProducts();
          }}
        />
      </div>
    )
  );
  const currencySwitch = waffo && (
    <div role="group" aria-label={t("payIn")} className="mt-4 flex justify-center">
      <div className="inline-flex rounded-lg bg-gray-100 p-1 text-sm dark:bg-gray-800">
        {([["CNY", t("payInCny")], ["USD", t("payInUsd")]] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={currency === value}
            onClick={() => setChosenCurrency(value)}
            className={`rounded-md px-4 py-1.5 transition-colors ${
              currency === value
                ? "bg-white font-medium text-slate-900 shadow-sm dark:bg-gray-700 dark:text-white"
                : "text-gray-600 hover:text-slate-900 dark:text-gray-300 dark:hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );

  const verifyPayment = async (sessionId: string) => {
    try {
      const response = await api.verifyPaymentSession(sessionId);
      if (response.data.status === "paid") {
        message.success("Payment successful!");
        const user = response.data.userInfo;
        dispatch(setUser(user));
      } else {
        message.error("Payment verification failed");
      }
    } catch (error) {
      console.error("Error verifying payment:", error);
      message.error("Failed to verify payment");
    } finally {
      // Clear the session_id parameter from the URL
      navigate(location.pathname, { replace: true });
    }
  };

  // Kept as it was chosen: once it is paid, the products on offer change
  const handleSelectPlan = (planId: string) => {
    const card = planCards.find((plan) => plan.id === planId)!;
    const product = shownProducts.find((p) => `${p.plan}:${p.duration}` === planId)!;
    setCheckoutPlan({
      title: t(card.title),
      symbol: SYMBOLS[currency],
      price: Number(product.price),
      regularPrice: product.regularPrice ? Number(product.regularPrice) : undefined,
      discount: product.discount,
      days: product.lifetime ? undefined : product.duration,
      renewal: product.recurring && {
        price: Number(product.regularPrice ?? product.price),
        period: product.recurring,
      },
    });
    setSelectedPlan(planId);
  };

  const cancelSubscription = async () => {
    try {
      const response = await api.cancelSubscription();
      if (response.data.plan.status === "cancelled") {
        // update user plan in local storage
        const user = JSON.parse(localStorage.getItem(USER_KEY) || "{}");
        user.plan = response.data.plan;
        dispatch(setUser(user));
        message.success(t("subscriptionCanceledSuccessfully"));
      } else {
        message.error(t("failedToCancelSubscription"));
      }
    } catch (error) {
      console.error("Error canceling subscription:", error);
      message.error(t("failedToCancelSubscription"));
    } finally {
      // refresh the page
      window.location.reload();
    }
  };

  const payment = usePayment((status) => {
    if (status.userInfo) dispatch(setUser(status.userInfo));
    setPaidUserInfo(status.userInfo ?? null);
    loadProducts();
    loadAccess();
    setCanApplyInvite(false);
  });
  const provider = currency === "USD" ? "waffo" : "alipay";
  const pay = () => {
    const [plan, duration] = selectedPlan!.split(":");
    payment.start({ plan, duration: Number(duration), provider, language: i18n.language });
  };
  const leaveCheckout = () => {
    payment.reset();
    setCheckoutPlan(null);
    setSelectedPlan(null);
  };
  // What was bought, once it is active
  const activeUntil = () => {
    const own = checkoutPlan?.renewal && subscriptions.find((s) => `${s.plan}:${s.duration}` === selectedPlan && s.periodEnd);
    if (own) return t("payPaidRenews", { date: formatTimestamp(own.periodEnd, "date") });
    if (checkoutPlan?.renewal) return undefined;
    const end = selectedPlan?.startsWith("AI:") ? access?.aiPackExpireTime : paidUserInfo?.plan?.expireTime;
    return end && end < Date.now() + LIFETIME_AFTER_MS ? t("payPaidUntil", { date: formatTimestamp(end, "date") }) : undefined;
  };

  const handleVerifyCode = async () => {
    try {
      setIsVerifying(true);
      const values = await verifyForm.validateFields();

      const response = await api.verifyMembershipCode(values.code);

      if (response.data && response.data.plan) {
        message.success("Membership activated successfully!");
        // Refresh user information
        await fetchUserInfo();
      }
    } catch (error) {
      console.error("Error verifying code:", error);
      const detail = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      if (detail) {
        message.error(`Verification failed: ${detail}`);
      } else {
        message.error("Failed to verify code. Please try again.");
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const fetchUserInfo = async () => {
    try {
      // Get current user email from Redux state
      const userEmail = userInfo?.email;

      if (!userEmail) {
        console.error("User email not found");
        return;
      }

      const response = await api.loadUserInfo(userEmail);
      if (response.data) {
        dispatch(setUser(response.data));
      }
    } catch (error) {
      console.error("Error fetching user info:", error);
    }
  };

  // Fetch payment history when tab is selected
  useEffect(() => {
    if (activeTab === "history") {
      setPaymentHistoryLoading(true);
      api
        .getZPayPaymentHistory()
        .then((res) => setPaymentHistory(res.data.orders || []))
        .catch(() => setPaymentHistory([]))
        .finally(() => setPaymentHistoryLoading(false));
    }
  }, [activeTab]);

  useEffect(() => {
    // Verify payment session if session_id is in URL params
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (sessionId) {
      verifyPayment(sessionId);
    }

    // Get user plan info
    const fetchUserPlan = async () => {
      try {
        if (userInfo) {
          // For Free users, create a currentPlan object
          if (!userInfo.plan || userInfo.plan.name === USER_PLAN.FREE) {
            setCurrentPlan({
              name: USER_PLAN.FREE,
              expireTime: null,
              isRecurring: false,
            });
          } else {
            // For paid users, set their plan details
            setCurrentPlan(userInfo.plan);
          }
        }
      } catch (error) {
        console.error("Error fetching user plan:", error);
      }
    };

    fetchUserPlan();
  }, [userInfo, dispatch]);

  // 桌面端渲染函数
  const renderDesktopView = () => (
    <ScrollableContainer ref={pageFit.containerRef}>
      <div ref={pageFit.contentRef} className="flow-root" style={{ zoom: pageFit.scale }}>
      <div className="text-center mb-6 mt-4 [@media(max-height:900px)]:mb-4 [@media(max-height:900px)]:mt-1">
        <h2 className="text-3xl [@media(max-height:900px)]:text-2xl font-bold mb-2 [@media(max-height:900px)]:mb-1 dark:text-white">
          {isLifetime ? <><CrownOutlined className="mr-2 text-amber-500" />{t("lifetimeMemberTitle")}</> : t("choosePlanTitle")}
        </h2>
        <p className="text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
          {isLifetime
            ? t(products.length ? "lifetimeMemberDesc" : "lifetimeAllUnlocked")
            : t(isLifetime === false ? "packMembershipDescription" : "choosePlanDescription")}
        </p>
        {lifetimeStatus}
      </div>

        <div className="w-full px-2 md:px-8 mb-2">
        {/* Custom tab component with better dark mode support */}
        <div className="flex justify-center mb-6 [@media(max-height:900px)]:mb-3">
          <div className="relative flex rounded-lg bg-gray-100 dark:bg-gray-800 p-1 shadow-md">
            {/* Purchase Plans Tab */}
            <button
              onClick={() => setActiveTab("plans")}
              className={`relative flex items-center gap-2 px-4 py-2 rounded-md transition-colors duration-200 ${
                activeTab === "plans"
                  ? "text-blue-600 dark:text-blue-400"
                  : "text-gray-600 dark:text-gray-300 hover:bg-gray-200/50 dark:hover:bg-gray-700/50"
              }`}
            >
              {activeTab === "plans" && (
                <motion.div
                  layoutId="active-tab-marker"
                  className="absolute inset-0 rounded-md bg-white dark:bg-gray-700 shadow-sm z-0"
                  transition={{ type: "spring", stiffness: 300, damping: 30 }}
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <CreditCardOutlined />
                <span>{t("purchasePlans")}</span>
              </span>
            </button>
            {/* Activate with Code Tab */}
            <button
              onClick={() => setActiveTab("code")}
              className={`relative flex items-center gap-2 px-4 py-2 rounded-md transition-colors duration-200 ${
                activeTab === "code"
                  ? "text-blue-600 dark:text-blue-400"
                  : "text-gray-600 dark:text-gray-300 hover:bg-gray-200/50 dark:hover:bg-gray-700/50"
              }`}
            >
              {activeTab === "code" && (
                <motion.div
                  layoutId="active-tab-marker"
                  className="absolute inset-0 rounded-md bg-white dark:bg-gray-700 shadow-sm z-0"
                  transition={{ type: "spring", stiffness: 300, damping: 30 }}
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <KeyOutlined />
                <span>{t("activateWithCode")}</span>
              </span>
            </button>
            {/* Payment History Tab */}
            <button
              onClick={() => setActiveTab("history")}
              className={`relative flex items-center gap-2 px-4 py-2 rounded-md transition-colors duration-200 ${
                activeTab === "history"
                  ? "text-blue-600 dark:text-blue-400"
                  : "text-gray-600 dark:text-gray-300 hover:bg-gray-200/50 dark:hover:bg-gray-700/50"
              }`}
            >
              {activeTab === "history" && (
                <motion.div
                  layoutId="active-tab-marker"
                  className="absolute inset-0 rounded-md bg-white dark:bg-gray-700 shadow-sm z-0"
                  transition={{ type: "spring", stiffness: 300, damping: 30 }}
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <CreditCardOutlined />
                <span>{t("paymentHistory")}</span>
              </span>
            </button>
          </div>
        </div>

        {/* Tab content */}
        <div className="mt-6 [@media(max-height:900px)]:mt-3">
          {/* Payment History Tab Content */}
          {activeTab === "history" && (
            <div
              className="bg-white dark:bg-gray-800 p-4 md:p-8 rounded-xl shadow-lg"
              style={{ overflow: "visible" }}
            >
              <div style={{ width: "100%" }}>
                <Table
                  loading={paymentHistoryLoading}
                  dataSource={paymentHistory}
                  rowKey="orderId"
                  pagination={{ pageSize: 8 }}
                  scroll={{ x: "max-content" }}
                  columns={[
                    {
                      title: t("orderId"),
                      dataIndex: "orderId",
                      key: "orderId",
                    },
                    {
                      title: t("plan"),
                      dataIndex: "planName",
                      key: "planName",
                    },
                    {
                      title: t("amount"),
                      dataIndex: "amount",
                      key: "amount",
                      render: (amount, order) => (order.currency === "USD" ? `$${amount}` : `¥${amount}`),
                    },
                    {
                      title: t("paymentType"),
                      dataIndex: "payType",
                      key: "payType",
                    },
                    { title: t("status"), dataIndex: "status", key: "status" },
                    {
                      title: t("createdAt"),
                      dataIndex: "createdAt",
                      key: "createdAt",
                      render: (text) =>
                        text ? formatTimestamp(text, "locale") : "-",
                    },
                    {
                      title: t("paidAt"),
                      dataIndex: "paidAt",
                      key: "paidAt",
                      render: (text) =>
                        text ? formatTimestamp(text, "locale") : "-",
                    },
                  ]}
                  locale={{
                    emptyText: paymentHistoryLoading
                      ? ""
                      : t("noPaymentHistory"),
                  }}
                  style={{ width: "100%" }}
                />
              </div>
            </div>
          )}
          {/* Purchase plans content */}
          {activeTab === "plans" && (
            <AnimatePresence mode="wait">
              {!checkoutPlan ? (
                <motion.div
                  key="plans"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  // All plans in one row, centred; scrolls sideways when the window is too narrow
                  className="mt-2 -mx-2 px-2 pt-4 pb-6 [@media(max-height:900px)]:pt-3 [@media(max-height:900px)]:pb-2 overflow-x-auto custom-scrollbar"
                >
                  {productsFailed ? (
                    <div role="alert" className="text-center text-sm dark:text-slate-200">
                      {t("packLoadFailed")}
                      <Button className="ml-2" onClick={() => { setProductsFailed(false); loadProducts(); }}>
                        {t("aiSummaryRetry")}
                      </Button>
                    </div>
                  ) : isLifetime === null ? (
                    // Products not loaded yet
                    <div role="status" aria-busy="true" className="flex items-center justify-center min-h-[360px]">
                      <LoadingOutlined className="text-4xl text-blue-500 dark:text-blue-400" />
                    </div>
                  ) : (
                  <>
                  <PackPreview limits={limits} />
                  <Subscriptions subscriptions={subscriptions} onChange={setSubscriptions} />
                  {inviteBanner}
                  {productCards.length > 0 && currencySwitch}
                  {planCards.length > 0 && (
                  <div
                    className="grid gap-3 [justify-content:safe_center] mt-5"
                    style={{ gridTemplateColumns: `repeat(${planCards.length}, minmax(190px, 316px))` }}
                  >
                  {planCards.map((plan) => (
                    <div key={plan.id}>
                      <PlanCard
                        {...plan}
                        limits={limits}
                        isCurrent={currentPlan?.name === plan.id}
                        currentPlan={currentPlan}
                        onSelect={() => handleSelectPlan(plan.id)}
                        onCancel={() => setSelectedPlan(null)}
                        onCancelSubscription={() => cancelSubscription()}
                      />
                    </div>
                  ))}
                  </div>
                  )}
                  <div className="max-w-3xl mx-auto mt-3 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    <p className="font-medium text-indigo-700 dark:text-indigo-300">{t("packEarlyReview")}</p>
                    <p>{t("packReportRules")}</p>
                    <p>{t("packReviewRules", limits)}</p>
                    <p>{t("packMaterial")} {t("packMetering")}</p>
                  </div>
                  </>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="payment"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                >
                  <Checkout
                    plan={checkoutPlan!}
                    provider={provider}
                    test={provider === "waffo" && waffo?.test}
                    phase={payment.phase}
                    orderId={payment.orderId}
                    activeUntil={activeUntil()}
                    onPay={pay}
                    onReopen={() => payment.reopen(provider)}
                    onCheck={payment.checkNow}
                    onBack={leaveCheckout}
                    onStart={() => navigate("/dictation/video")}
                    onDone={leaveCheckout}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          )}

          {/* Activate code content */}
          {activeTab === "code" && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-md mx-auto mt-8 bg-white dark:bg-gray-800 p-8 rounded-xl shadow-lg"
            >
              {/* Code redemption form */}
              <div className="text-center mb-6">
                <div className="text-blue-500 mb-4 text-4xl">
                  <KeyOutlined />
                </div>
                <h3 className="text-xl font-bold dark:text-white">
                  {t("redeemMembershipCode")}
                </h3>
                <p className="text-gray-600 dark:text-gray-300 mt-2">
                  {t("enterVerificationCodeBelow")}
                </p>
              </div>

              {/* Verification code input form */}
              <Form form={verifyForm} layout="vertical">
                <Form.Item
                  name="code"
                  label={
                    <span className="dark:text-white">
                      {t("verificationCode")}
                    </span>
                  }
                  rules={[
                    {
                      required: true,
                      message: t("pleaseEnterVerificationCode"),
                    },
                  ]}
                >
                  <Input
                    placeholder={t("enterVerificationCode")}
                    className="dark:bg-gray-700 dark:text-white"
                    size="large"
                  />
                </Form.Item>

                <Form.Item>
                  <Button
                    type="primary"
                    size="large"
                    onClick={handleVerifyCode}
                    loading={isVerifying}
                    className="w-full"
                  >
                    {t("activateMembership")}
                  </Button>
                </Form.Item>
              </Form>

              {/* Help text */}
              <div className="mt-4 text-sm text-gray-500 dark:text-gray-400">
                <p>{t("verificationCodeDescription")}</p>
              </div>
            </motion.div>
          )}

          {/* Manage subscription content */}
          {activeTab === "manage" &&
            currentPlan &&
            currentPlan.name !== USER_PLAN.FREE && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-md mx-auto mt-8 bg-white dark:bg-gray-800 p-8 rounded-xl shadow-lg"
              >
                {/* Current membership details */}
                <div className="text-center mb-6">
                  <h3 className="text-xl font-bold dark:text-white">
                    {t("currentMembership")}
                  </h3>
                </div>

                {/* Membership information */}
                <div className="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg mb-6">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium dark:text-white">
                      {t("plan")}:
                    </span>
                    <span className="font-bold text-blue-600 dark:text-blue-400">
                      {t(currentPlan.name.toLowerCase() + "Plan")}
                    </span>
                  </div>

                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium dark:text-white">
                      {t("status")}:
                    </span>
                    <span className="font-medium">
                      {currentPlan.isRecurring === true ? (
                        <span className="text-green-600 dark:text-green-400">
                          {t("activeRecurring")}
                        </span>
                      ) : (
                        <span className="text-blue-600 dark:text-blue-400">
                          {t("active")}
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="font-medium dark:text-white">
                      {t("expires")}:
                    </span>
                    <span className="font-medium dark:text-white">
                      {currentPlan.expireTime
                        ? formatExpiry(currentPlan.expireTime, t, "datetime")
                        : t("notAvailable")}
                    </span>
                  </div>

                  {aiPackExpireTime && (
                    <div className="flex justify-between items-center mt-2">
                      <span className="font-medium dark:text-white">
                        {t("aiPackExpires")}:
                      </span>
                      <span className="font-medium dark:text-white">
                        {aiPackExpireTime > Date.now()
                          ? formatExpiry(aiPackExpireTime, t, "datetime")
                          : t("aiPackExpired")}
                      </span>
                    </div>
                  )}
                </div>

                {/* Cancel subscription button (only for recurring plans) */}
                {currentPlan.isRecurring === true && (
                  <Button
                    danger
                    size="large"
                    onClick={() => {
                      Modal.confirm({
                        title: t("cancelSubscriptionConfirm"),
                        icon: <ExclamationCircleOutlined />,
                        content: t("cancelSubscriptionWarning"),
                        onOk: cancelSubscription,
                      });
                    }}
                    className="w-full"
                  >
                    {t("cancelSubscription")}
                  </Button>
                )}
              </motion.div>
            )}
        </div>
      </div>
      </div>

    </ScrollableContainer>
  );

  return (
    <>
      <div className="h-full">
        {renderDesktopView()}
      </div>
      

    </>
  );
};
