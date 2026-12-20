import { useState } from "react";
import { Button, Empty, Modal, Popconfirm, Spin, Tag, message } from "antd";
import { HistoryOutlined } from "@ant-design/icons";
import { api } from "@/api/api";

interface Edition {
  version: string;
  source: string;
  rows: number;
  active: boolean;
  time?: string;
}

interface Props {
  channelId: string;
  videoId: string;
  current: string;
  onOpen: () => void;
  onActivated: () => void;
}

export default function TranscriptVersions({ channelId, videoId, current, onOpen, onActivated }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editions, setEditions] = useState<Edition[]>([]);

  const load = async () => {
    onOpen();
    setOpen(true);
    setBusy(true);
    setEditions([]);
    try {
      const { data } = await api.getTranscriptVersions(channelId, videoId);
      if (data.current !== current) {
        message.warning("A newer transcript is available. Reopen the editor before switching versions.");
        return;
      }
      setEditions(data.editions);
    } catch {
      message.error("Could not load transcript versions.");
    } finally {
      setBusy(false);
    }
  };

  const activate = async (version: string) => {
    setBusy(true);
    try {
      await api.activateTranscriptVersion(channelId, videoId, version, current);
      message.success("Default transcript updated for new learners.");
      setOpen(false);
      onActivated();
    } catch {
      message.error("Could not switch versions. Reopen the editor and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="small" icon={<HistoryOutlined />} onClick={load} block>Transcript versions</Button>
      <Modal
        className="admin-glass-modal"
        title="Transcript versions"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        closable={!busy}
        keyboard={!busy}
        maskClosable={!busy}
      >
        <p className="mb-3 text-sm">Existing learners keep their original sentences and answers. Switching versions changes only the default for new learners.</p>
        <Spin spinning={busy}>
          <div className="max-h-[55vh] overflow-y-auto">
            {!busy && !editions.length && <Empty description="No versions available" />}
            {editions.map((row) => (
              <div key={row.version} className="flex items-center justify-between gap-3 border-t border-slate-300/50 py-3">
                <div>
                  <strong>{row.rows} {row.rows === 1 ? "sentence" : "sentences"}</strong> · {row.source}
                  <div className="text-xs opacity-70">
                    {row.time ? new Date(Number(row.time)).toLocaleString() : "Original"} · <code>{row.version.slice(0, 10)}</code>
                  </div>
                </div>
                {row.active ? <Tag color="green">Default</Tag> : (
                  <Popconfirm
                    title="Use this version for new learners?"
                    description="The editor will reload. Unsaved changes will be discarded."
                    okText="Use version"
                    onConfirm={() => activate(row.version)}
                  >
                    <Button size="small" disabled={busy}>Use version</Button>
                  </Popconfirm>
                )}
              </div>
            ))}
          </div>
        </Spin>
      </Modal>
    </>
  );
}
