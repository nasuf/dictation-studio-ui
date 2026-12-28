import { useCallback, useEffect, useState } from "react";
import { Alert, Modal, Spin, Switch, message } from "antd";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import type { PaymentMethodState } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";

/** Which ways to pay take new orders. Each switch applies at once, and is in the audit trail. */
export default function MethodsTab({ reloadKey }: { reloadKey: number }) {
  const { t } = useTranslation();
  const [methods, setMethods] = useState<PaymentMethodState[] | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .getPaymentMethods()
      .then((response) => setMethods(response.data.methods))
      .catch(() => message.error(t("billingLoadFailed")));
  }, [t]);
  useEffect(load, [load, reloadKey]);

  const save = async ({ method }: PaymentMethodState, isOpen: boolean) => {
    setSaving(method);
    try {
      const response = await api.switchPaymentMethod(method, isOpen);
      setMethods(response.data.methods);
      message.success(t("methodSaved"));
    } catch (error) {
      console.error("Error switching a way to pay:", error);
      message.error(t("billingLoadFailed"));
      load();
    } finally {
      setSaving(null);
    }
  };
  // Closing one takes something away from buyers, so it asks first
  const change = (state: PaymentMethodState, isOpen: boolean) =>
    isOpen
      ? save(state, true)
      : Modal.confirm({
          title: t("methodConfirm", { name: t(`methodName_${state.method}`) }),
          content: t("methodsHint"),
          okText: t("methodClose"),
          okButtonProps: { danger: true },
          cancelText: t("cancel"),
          centered: true,
          onOk: () => save(state, false),
        });

  if (!methods) return <Spin className="block py-10 text-center" />;
  return (
    <div className="max-w-2xl space-y-4">
      <p className="text-sm text-gray-600 dark:text-gray-300">{t("methodsHint")}</p>
      {methods.every((state) => !state.isOpen) && <Alert type="warning" showIcon message={t("methodAllClosed")} />}
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 dark:divide-white/10 dark:border-white/10">
        {methods.map((state) => (
          <li key={state.method} className="flex items-center gap-4 px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-gray-900 dark:text-white">{t(`methodName_${state.method}`)}</p>
              <p className="text-sm text-gray-600 dark:text-gray-300">{t(`methodText_${state.method}`)}</p>
              {state.updatedAt && (
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  {t("methodChanged", { time: formatTimestamp(state.updatedAt, "datetime"), actor: state.updatedBy })}
                </p>
              )}
            </div>
            <Switch
              aria-label={t(`methodName_${state.method}`)}
              // The app styles every switch as its theme switch, the same on and off
              className={`[&.ant-switch]:!bg-none ${state.isOpen ? "[&.ant-switch]:!bg-emerald-600" : "[&.ant-switch]:!bg-gray-500"}`}
              checked={state.isOpen}
              loading={saving === state.method}
              disabled={saving !== null}
              checkedChildren={t("methodOpen")}
              unCheckedChildren={t("methodClosed")}
              onChange={(isOpen) => change(state, isOpen)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
