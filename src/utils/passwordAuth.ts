import type { AuthError } from "@supabase/supabase-js";
import config from "@/config";
import { supabase } from "@/utils/supabaseClient";
import { encryptPasswordDeterministic } from "@/utils/encryption";

// Emails a link that opens /reset-password with a session for setting a new password. Supabase answers
// the same whether or not the email has an account.
export const sendResetEmail = (email: string) =>
  supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${config.UI_HOST}/reset-password`,
  });

// Where the link in the verification email ends up
export const signUpOptions = { emailRedirectTo: `${config.UI_HOST}/signup-success` };

// Sends the verification email of a new account again; only the latest link works
export const resendSignUpEmail = (email: string) =>
  supabase.auth.resend({ type: "signup", email, options: signUpOptions });

// Supabase keeps the password we derive from the typed one (see encryptPasswordDeterministic), so a
// password set here signs in through the email form
export const setPassword = async (email: string, password: string) =>
  supabase.auth.updateUser({ password: await encryptPasswordDeterministic(password, email) });

// The error when the password doesn't sign in to the account, or null when it does. Tries the derived
// password, then the typed one for accounts made before passwords were derived. Signing in also
// refreshes the session.
export const checkPassword = async (email: string, password: string) => {
  const encrypted = await supabase.auth.signInWithPassword({
    email,
    password: await encryptPasswordDeterministic(password, email),
  });
  if (!encrypted.error) return null;
  const original = await supabase.auth.signInWithPassword({ email, password });
  return original.error;
};

// Translation key for a failed password update or reset email
export const authErrorKey = (error: AuthError, fallback: string) => {
  if (error.code === "same_password") return "passwordSameAsOld";
  if (error.status === 429) return "authTooManyRequests";
  return fallback;
};
