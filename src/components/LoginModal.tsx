import React from "react";
import { Modal } from "antd";
import { CheckCircleFilled } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import AuthForm from "@/components/AuthForm";

const FEATURES = ["authFeature1", "authFeature2", "authFeature3"];

interface LoginModalProps {
  visible: boolean;
  onClose: () => void;
}

const LoginModal: React.FC<LoginModalProps> = ({ visible, onClose }) => {
  const { t } = useTranslation();

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      footer={null}
      width={880}
      centered
      destroyOnHidden
      rootClassName="auth-modal"
    >
      <div className="flex min-h-[560px]">
        {/* Brand panel: liquid colour behind glass, hidden on small screens */}
        <div className="relative hidden md:flex w-[44%] flex-col justify-between overflow-hidden p-8 text-white">
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 dark:from-indigo-700 dark:via-violet-700 dark:to-fuchsia-700" />
          <div className="auth-liquid absolute -top-24 -left-20 w-72 h-72 rounded-full bg-sky-300/60" />
          <div
            className="auth-liquid absolute bottom-[-6rem] right-[-5rem] w-80 h-80 rounded-full bg-pink-300/50"
            style={{ animationDelay: "-6s" }}
          />
          <div className="absolute inset-0 backdrop-blur-2xl bg-white/5" />
          <div className="relative flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl flex items-center justify-center bg-white/20 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
              {/* The mark in public/favicon.svg, without its tile */}
              <svg viewBox="4.5 4.5 39 39" fill="currentColor" aria-hidden="true" className="w-7 h-7">
                <path
                  fillRule="evenodd"
                  d="M21 9h6v30h-6v-1.6A10.5 10.5 0 1 1 21 19.6zM16.5 24a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z"
                />
                <path d="M30 33h12v6H30z" opacity=".6" />
              </svg>
            </span>
            <span className="text-lg font-semibold tracking-tight">
              Dictation Studio
            </span>
          </div>
          <div className="relative">
            <h2 className="text-3xl font-bold leading-tight mb-3 text-white">
              {t("authHeadline")}
            </h2>
            <p className="text-white/80 leading-relaxed mb-6">
              {t("authTagline")}
            </p>
            <ul className="space-y-2.5">
              {FEATURES.map((key, index) => (
                <motion.li
                  key={key}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    delay: 0.15 + index * 0.08,
                    duration: 0.4,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="flex items-center gap-3 rounded-xl px-3 py-2 bg-white/10 border border-white/20 backdrop-blur-md"
                >
                  <CheckCircleFilled className="text-white/90" />
                  <span className="text-sm">{t(key)}</span>
                </motion.li>
              ))}
            </ul>
          </div>
          <p className="relative text-xs text-white/60">
            © {new Date().getFullYear()} Dictation Studio
          </p>
        </div>

        {/* Form */}
        <div className="flex-1 flex flex-col px-6 py-8 sm:px-10 overflow-y-auto max-h-[90vh]">
          <AuthForm onDone={onClose} />
        </div>
      </div>
    </Modal>
  );
};

export default LoginModal;
