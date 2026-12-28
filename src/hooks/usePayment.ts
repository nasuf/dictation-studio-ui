import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/api/api";
import type { PayMethod } from "@/utils/plans";
import type { PaymentOrder } from "@/utils/type";

const POLL_MS = 3000;
// Then the page stops asking. A later payment is still granted, by the provider's message to the server
const GIVE_UP_MS = 15 * 60 * 1000;
// How long "checking" lasts after the payment window closed, before it says that nothing has arrived
const CLOSED_WAIT_MS = 15 * 1000;

export type PaymentPhase =
  | "idle"
  | "opening" // creating the order
  | "waiting" // the payment window is open
  | "blocked" // the browser didn't open it
  | "checking" // it was closed, or the user says they paid
  | "unpaid" // still nothing; it goes on asking
  | "paid"
  | "failed"
  | "timeout"
  | "repriced" // an admin has just changed the price: no order, the user has to see the new one
  | "error"; // no order could be created

export interface PaymentRequest {
  plan: string;
  duration: number;
  method: PayMethod;
  price: string;
  language: string;
}

/** One order, from opening the provider's page in a window of its own to the moment the server has granted it. */
export function usePayment(onPaid: (status: PaymentOrder) => void) {
  const [phase, setPhase] = useState<PaymentPhase>("idle");
  const [order, setOrder] = useState<{ id: string; url: string } | null>(null);
  const paidRef = useRef(onPaid);
  paidRef.current = onPaid;
  // The running order: its check and its end. Replaced as a whole, so nothing of an old order can act on a new one
  const running = useRef<{ check: (asked?: boolean) => void; watch: (popup: Window | null) => void; stop: () => void } | null>(null);

  const stop = useCallback(() => {
    running.current?.stop();
    running.current = null;
  }, []);

  const reset = useCallback(() => {
    stop();
    setOrder(null);
    setPhase("idle");
  }, [stop]);

  useEffect(() => {
    // Back from the bank's or Alipay's app
    const onVisible = () => document.visibilityState === "visible" && running.current?.check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      stop();
    };
  }, [stop]);

  const track = (orderId: string) => {
    let stopped = false;
    let asking = false;
    let poll: ReturnType<typeof setTimeout>;
    let closed: ReturnType<typeof setInterval>;
    let verdict: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + GIVE_UP_MS;
    const end = (last: PaymentPhase) => {
      stop();
      setPhase(last);
    };
    const checking = () => {
      setPhase("checking");
      clearTimeout(verdict);
      verdict = setTimeout(() => setPhase((now) => (now === "checking" ? "unpaid" : now)), CLOSED_WAIT_MS);
    };
    const check = async (asked = false) => {
      if (stopped) return;
      if (asked) checking();
      if (asking) return;
      asking = true;
      clearTimeout(poll);
      try {
        const { data } = await api.getOrderStatus(orderId);
        if (stopped) return;
        if (data.status === "paid") {
          end("paid");
          paidRef.current(data);
          return;
        }
        if (data.status === "failed" || data.status === "expired") return end("failed");
      } catch (error) {
        // The connection may drop while the user pays: ask again
        console.error("Error checking the order:", error);
      } finally {
        asking = false;
      }
      if (stopped) return;
      if (Date.now() >= deadline) return end("timeout");
      poll = setTimeout(check, POLL_MS);
    };
    const watch = (popup: Window | null) => {
      clearInterval(closed);
      clearTimeout(verdict);
      if (!popup || popup.closed) return setPhase("blocked");
      setPhase("waiting");
      closed = setInterval(() => {
        if (!popup.closed) return;
        clearInterval(closed);
        check(true);
      }, 1000);
    };
    running.current = {
      check,
      watch,
      stop: () => {
        stopped = true;
        clearTimeout(poll);
        clearTimeout(verdict);
        clearInterval(closed);
      },
    };
    poll = setTimeout(check, POLL_MS);
  };

  const openWindow = (url = "") =>
    window.open(url, "ds_payment", "width=1100,height=800,scrollbars=yes,resizable=yes");

  /** Call it straight from a click: a window opened after waiting for the server would be blocked. */
  const start = async ({ plan, duration, method, price, language }: PaymentRequest) => {
    stop();
    setOrder(null);
    setPhase("opening");
    const popup = openWindow();
    try {
      const { data } = await api.createOrder(plan, duration, method, price, language);
      setOrder({ id: data.orderId, url: data.paymentUrl });
      track(data.orderId);
      if (popup && !popup.closed) {
        // The payment page can't reach back into this one
        popup.opener = null;
        popup.location.href = data.paymentUrl;
      }
      running.current!.watch(popup);
    } catch (error) {
      console.error("Error creating the order:", error);
      popup?.close();
      const { reason } = (error as { response?: { data?: { reason?: string } } }).response?.data ?? {};
      setPhase(reason === "price_changed" ? "repriced" : "error");
    }
  };

  /** Open the same order's page again. Call it straight from a click. */
  const reopen = () => {
    if (!order || !running.current) return;
    const popup = openWindow(order.url);
    if (popup) popup.opener = null;
    running.current.watch(popup);
  };

  return { phase, orderId: order?.id, url: order?.url, start, reopen, reset, checkNow: () => running.current?.check(true) };
}
