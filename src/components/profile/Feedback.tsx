import { useCallback, useEffect, useState } from "react";
import { Button, Empty, Form, Image, Input, message, Upload } from "antd";
import { ReloadOutlined, SendOutlined, UploadOutlined } from "@ant-design/icons";
import type { RcFile, UploadFile } from "antd/es/upload/interface";
import { api } from "@/api/api";
import { useTranslation } from "react-i18next";
import type { FeedbackMessage } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";

const { TextArea } = Input;

export default function Feedback() {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<FeedbackMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [form] = Form.useForm();
  const fetchMessages = useCallback(async () => {
    setLoading(true);
    try { const { data } = await api.getFeedbackMessages(); setMessages(data); }
    catch (error) { console.error("Error fetching feedback messages:", error); message.error(t("errorFetchingFeedback")); }
    finally { setLoading(false); }
  }, [t]);
  useEffect(() => { void fetchMessages(); }, [fetchMessages]);
  const beforeUpload = (file: RcFile) => {
    if (file.size > 1024 * 1024) { message.error(t("imageSizeLimit")); return false; }
    if (!file.type.startsWith("image/")) { message.error(t("onlyImagesAllowed")); return false; }
    setFileList([{ uid: file.uid, name: file.name, status: "done", originFileObj: file }]);
    return false;
  };
  const submit = async (values: { content?: string }) => {
    if (!values.content?.trim()) { message.error(t("contentCannotBeEmpty")); return; }
    setSubmitting(true);
    try {
      const data = new FormData(); data.append("message", values.content.trim());
      const image = fileList[0]?.originFileObj; if (image) data.append("images", image);
      await api.submitFeedback(data); message.success(t("feedbackSubmitted")); form.resetFields(); setFileList([]); await fetchMessages();
    } catch (error) { console.error("Error submitting feedback:", error); message.error(t("errorSubmittingFeedback")); }
    finally { setSubmitting(false); }
  };
  return <div className="h-full overflow-hidden p-4 md:p-6">
    <section className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-white/[.05]">
      <header className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-white/10"><h1 className="text-lg font-semibold text-slate-900 dark:text-white">{t("feedbackHistory")}</h1><Button icon={<ReloadOutlined />} onClick={() => void fetchMessages()} loading={loading}>{t("refresh")}</Button></header>
      <div className="min-h-0 flex-1 overflow-auto p-5">
        {loading ? <div className="grid h-48 place-items-center"><span className="animate-spin text-2xl">◌</span></div> : messages.length ? <div className="space-y-3">{messages.map((item, index) => <div key={`${item.timestamp}-${index}`} className={`flex ${item.senderType === "admin" ? "justify-end" : "justify-start"}`}><article className={`max-w-[min(90%,42rem)] rounded-2xl px-4 py-3 ${item.senderType === "admin" ? "bg-blue-500/10 dark:bg-blue-500/15" : "bg-slate-100/90 dark:bg-white/[.08]"}`}><p className="mb-1 text-xs text-slate-500 dark:text-slate-400">{formatTimestamp(item.timestamp, "locale")}{item.senderType === "admin" && " · Admin"}</p>{item.message && <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-100">{item.message}</p>}{Array.isArray(item.images) && <div className="mt-2 flex flex-wrap gap-2">{item.images.map((img, imageIndex) => <Image key={imageIndex} src={img} alt="Feedback" className="rounded-xl" style={{ maxHeight: 200 }} />)}</div>}</article></div>)}</div> : <Empty description={<span className="dark:text-slate-300">{t("noFeedback")}</span>} />}
      </div>
      <div className="border-t border-slate-200/80 p-5 dark:border-white/10"><Form form={form} onFinish={submit}><Form.Item name="content" className="mb-3"><TextArea rows={4} placeholder={t("enterFeedback")} className="rounded-xl border-slate-200/80 bg-white/80 dark:border-white/10 dark:bg-white/[.06] dark:text-white" /></Form.Item><div className="flex flex-wrap items-center justify-between gap-3"><Upload beforeUpload={beforeUpload} fileList={fileList} onRemove={() => setFileList([])} maxCount={1} accept="image/*"><Button icon={<UploadOutlined />}>{t("uploadImage")}</Button></Upload><Button type="primary" icon={<SendOutlined />} onClick={() => form.submit()} loading={submitting}>{t("send")}</Button></div></Form></div>
    </section>
  </div>;
}
