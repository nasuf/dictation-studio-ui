// The address a verification email went to, kept for this tab so a reload still says to look for it
const KEY = "pendingSignUp";
export const RESEND_AFTER_SECONDS = 60;

export interface PendingSignUp {
  email: string;
  // When the last email went out (epoch ms), 0 if not from here
  sentAt: number;
}

export function pendingSignUp(): PendingSignUp | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return typeof kept?.email === "string" && typeof kept.sentAt === "number" ? kept : null;
  } catch {
    return null;
  }
}

export function keepPendingSignUp(pending: PendingSignUp | null) {
  if (pending) sessionStorage.setItem(KEY, JSON.stringify(pending));
  else sessionStorage.removeItem(KEY);
}

// Supabase sends one address at most one email a minute
export const secondsUntilResend = (sentAt: number, now: number) =>
  Math.min(RESEND_AFTER_SECONDS, Math.max(0, Math.ceil(RESEND_AFTER_SECONDS - (now - sentAt) / 1000)));
