import React from "react";
import { ArrowRightOutlined, LoadingOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import type { RootState } from "@/redux/store";

interface AccountGateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  signIn: () => void;
  children: React.ReactNode;
}

// A page of the learner's own data: signed-out visitors get a card saying what it holds and a way
// to sign in. A direct link must also be safe while a saved sign-in is being restored. Remounting
// on an account change makes the old data disappear before the next learner's request starts.
export default function AccountGate({ icon, title, description, signIn, children }: AccountGateProps) {
  const { t } = useTranslation();
  const status = useSelector((state: RootState) => state.user.authStatus);
  const email = useSelector((state: RootState) => state.user.userInfo?.email);
  if (status === "authenticated" && email) return <React.Fragment key={email}>{children}</React.Fragment>;
  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className="min-h-full grid place-items-center p-4">
        {status === "restoring" ? (
          <div role="status" className="inline-flex items-center gap-2 text-sm dark:text-slate-200">
            <LoadingOutlined /> {t("loading")}
          </div>
        ) : (
          <section className="glass glass-card w-full max-w-md rounded-3xl p-7 text-center">
            <span className="inline-flex items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 h-12 w-12 text-2xl">
              {icon}
            </span>
            <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">{title}</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{description}</p>
            <button type="button" onClick={signIn} className="glass-btn glass-btn-accent mt-5 !h-11 !px-6 gap-2">
              {t("signIn")} / {t("signUp")} <ArrowRightOutlined />
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
