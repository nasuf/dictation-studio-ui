import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Empty, Input, Modal, Select, Spin, Button, message } from "antd";
import { LinkOutlined, ReloadOutlined, TranslationOutlined, YoutubeOutlined } from "@ant-design/icons";
import { api } from "@/api/api";
import { LANGUAGES } from "@/utils/const";
import type { ChannelRecommendationItem } from "@/utils/type";

const field = "w-full rounded-xl border border-slate-200/80 bg-white/80 dark:border-white/10 dark:bg-white/[.06]";

export default function ChannelRecommendation() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [channelLink, setChannelLink] = useState("");
  const [channelName, setChannelName] = useState("");
  const [selectedLanguage, setSelectedLanguage] = useState("en");
  const [recommendations, setRecommendations] = useState<ChannelRecommendationItem[]>([]);
  const [modalVisible, setModalVisible] = useState(false);

  const languageOptions = Object.entries(LANGUAGES).filter(([key]) => key !== "All").map(([key, value]) => ({ label: t(key.toLowerCase()), value }));
  const fetchRecommendations = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.getChannelRecommendations();
      setRecommendations([...data].sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()));
    } catch (error) {
      console.error("Error fetching channel recommendations:", error);
      message.error(t("errorFetchingChannelRecommendations"));
    } finally { setLoading(false); }
  }, [t]);
  useEffect(() => { void fetchRecommendations(); }, [fetchRecommendations]);

  const submit = async () => {
    const link = channelLink.trim();
    const name = channelName.trim();
    if (!link) return message.error(t("pleaseEnterYoutubeChannelLink"));
    if (!/^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+$/.test(link)) return message.error(t("pleaseEnterValidYoutubeUrl"));
    if (!name) return message.error(t("pleaseEnterChannelName"));
    setSubmitting(true);
    try {
      await api.submitChannelRecommendation({ link, language: selectedLanguage, name });
      message.success(t("channelRecommendationSubmitted"));
      setChannelLink(""); setChannelName(""); setModalVisible(false);
      await fetchRecommendations();
    } catch (error) {
      console.error("Error submitting channel recommendation:", error);
      message.error(t("errorSubmittingChannelRecommendation"));
    } finally { setSubmitting(false); }
  };
  const statusClass = (status: string) => status === "approved" ? "text-emerald-600 dark:text-emerald-400" : status === "rejected" ? "text-rose-600 dark:text-rose-400" : "text-amber-600 dark:text-amber-400";

  return <div className="h-full overflow-hidden p-4 md:p-6">
    <section className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-white/[.05]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-white/10">
        <h1 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white"><YoutubeOutlined className="text-red-500" />{t("yourRecommendedChannels")}</h1>
        <div className="flex gap-2"><Button type="primary" onClick={() => setModalVisible(true)}>{t("recommendYoutubeChannel")}</Button><Button icon={<ReloadOutlined />} onClick={() => void fetchRecommendations()} loading={loading}>{t("refresh")}</Button></div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-5">
        {loading ? <div className="grid h-48 place-items-center"><Spin size="large" /></div> : recommendations.length ? <div className="grid gap-3">{recommendations.map((item) => <article key={`${item.link}-${item.submittedAt}`} className="rounded-xl border border-slate-200/80 bg-white/70 px-4 py-3 transition-colors hover:border-blue-300/70 dark:border-white/10 dark:bg-white/[.03] dark:hover:border-blue-400/40"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><a href={item.link} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-600 hover:underline dark:text-blue-300">{item.name}</a>{item.language && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500 dark:bg-white/10 dark:text-slate-300">{Object.keys(LANGUAGES).find((key) => LANGUAGES[key as keyof typeof LANGUAGES] === item.language) || item.language}</span>}</div><p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{item.link}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("submitted")}: {new Date(item.submittedAt).toLocaleDateString()}</p>{item.status === "rejected" && <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">{item.reason}</p>}</div><span className={`text-sm font-medium ${statusClass(item.status)}`}>{t(item.status)}</span></div></article>)}</div> : <Empty description={<span className="dark:text-gray-400">{t("noRecommendedChannelsYet")}</span>} image={Empty.PRESENTED_IMAGE_SIMPLE} />}
      </div>
    </section>
    <Modal open={modalVisible} onCancel={() => !submitting && setModalVisible(false)} footer={null} title={<span className="flex items-center gap-2"><YoutubeOutlined className="text-red-500" />{t("recommendYoutubeChannel")}</span>} width={500} destroyOnHidden>
      <div className="space-y-4 pt-3"><p className="text-sm text-slate-500 dark:text-slate-400">{t("helpUsGrowByRecommending")}</p><Input className={field} size="large" prefix={<LinkOutlined />} placeholder={t("enterYoutubeChannelLink")} value={channelLink} onChange={(e) => setChannelLink(e.target.value)} /><Input className={field} size="large" placeholder={t("enterChannelName")} value={channelName} onChange={(e) => setChannelName(e.target.value)} /><div className="flex items-center gap-3"><TranslationOutlined className="text-slate-400" /><Select className="channel-recommendation-select flex-1" popupClassName="channel-recommendation-select-dropdown" size="large" value={selectedLanguage} onChange={setSelectedLanguage} options={languageOptions} /></div><div className="grid gap-2 pt-2"><Button type="primary" size="large" loading={submitting} onClick={() => void submit()}>{submitting ? t("submitting") : t("submit")}</Button><Button size="large" onClick={() => setModalVisible(false)} disabled={submitting}>{t("cancel")}</Button></div></div>
    </Modal>
  </div>;
}
