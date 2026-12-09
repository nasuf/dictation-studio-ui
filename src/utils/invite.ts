import { message } from "antd";
import i18n from "@/utils/i18n";
import { supabase } from "@/utils/supabaseClient";
import { UI_HOST } from "@/api/api";
import { INVITE_CODE_KEY } from "@/utils/const";
import { InviteLoginResult, UserInfo } from "@/utils/type";

// Same as payments.referrals.normalize on the server: 6 chars without 0/O/1/I, uppercase
const CODE_PATTERN = /^[2-9A-HJ-NP-Z]{6}$/;

export const normalizeInviteCode = (code: string | null | undefined): string | null => {
  const normalized = (code || "").replace(/\s+/g, "").toUpperCase();
  return CODE_PATTERN.test(normalized) ? normalized : null;
};

export const pendingInviteCode = (): string | null =>
  normalizeInviteCode(localStorage.getItem(INVITE_CODE_KEY));

// Keep ?ref=CODE for the next login and take it out of the address bar
export const captureInviteCode = () => {
  const url = new URL(window.location.href);
  const ref = url.searchParams.get("ref");
  if (ref === null) return;
  const code = normalizeInviteCode(ref);
  if (code) localStorage.setItem(INVITE_CODE_KEY, code);
  url.searchParams.delete("ref");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
};

export const inviteLink = (code: string) => `${UI_HOST}/?ref=${code}`;

// "0.80" -> {zhe: "8", percent: 20}, for "8折" and "20% off"
export const discountParams = (discount: string | number) => {
  const value = Number(discount);
  return { zhe: String(Math.round(value * 100) / 10), percent: Math.round((1 - value) * 100) };
};

// The invite code to send with a login: the one typed at email sign-up (kept in the Supabase profile),
// else the one from an invite link
export const inviteCodeForLogin = (profileCode?: string | null) =>
  normalizeInviteCode(profileCode) ?? pendingInviteCode() ?? undefined;

// A login that sent an invite code is done with it: say whether it applied, and forget it unless
// it failed for a reason worth retrying. Returns the user without the invite result.
export const takeInviteResult = (
  user: UserInfo & { invite?: InviteLoginResult },
  sentCode: string | undefined,
  profileCode?: string | null
): UserInfo => {
  const { invite, ...rest } = user;
  if (invite?.bound && invite.discount) {
    message.success(i18n.t("inviteAppliedMessage", discountParams(invite.discount)), 6);
  } else if (invite && !invite.bound) {
    const key = `inviteRejected_${invite.reason}`;
    message.warning(i18n.exists(key) ? i18n.t(key) : i18n.t("inviteRejected_error"), 6);
  }
  if (sentCode && invite?.reason !== "error") {
    localStorage.removeItem(INVITE_CODE_KEY);
    // Else every login would send the sign-up code again. Deferred: calling Supabase inside
    // onAuthStateChange can deadlock.
    if (profileCode) {
      setTimeout(() => supabase.auth.updateUser({ data: { invite_code: null } }), 0);
    }
  }
  return rest;
};
