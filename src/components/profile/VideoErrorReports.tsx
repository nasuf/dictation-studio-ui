import React, { useState, useEffect } from "react";
import { Table, Tag, Button, Modal, message, Card, Empty } from "antd";
import {
  ExclamationCircleOutlined,
  EyeOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { VideoErrorReport } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";

const UserVideoErrorReports: React.FC = () => {
  const { t } = useTranslation();
  const [reports, setReports] = useState<VideoErrorReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedReport, setSelectedReport] = useState<VideoErrorReport | null>(
    null
  );
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    try {
      setLoading(true);
      const response = await api.getVideoErrorReports();
      setReports(response.data);
    } catch (error) {
      console.error("Error fetching video error reports:", error);
      message.error(t("errorFetchingReports"));
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetails = (report: VideoErrorReport) => {
    setSelectedReport(report);
    setDetailModalVisible(true);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return "orange";
      case "resolved":
        return "green";
      case "rejected":
        return "red";
      default:
        return "default";
    }
  };

  const getErrorTypeLabel = (errorType: string) => {
    const types: Record<string, string> = {
      transcript_error: t("transcriptError"),
      timing_error: t("timingError"),
      missing_content: t("missingContent"),
      other: t("errorTypeOther"),
    };
    return types[errorType] || errorType;
  };

  const columns = [
    {
      title: t("reportId"),
      dataIndex: "id",
      key: "id",
      width: 180,
    },
    {
      title: t("channelName"),
      dataIndex: "channelName",
      key: "channelName",
      width: 180,
    },
    {
      title: t("videoTitle"),
      dataIndex: "videoTitle",
      key: "videoTitle",
      width: 180,
    },
    {
      title: t("errorType"),
      dataIndex: "errorType",
      key: "errorType",
      width: 120,
      render: (errorType: string) => (
        <Tag color="blue" className="text-xs">
          {getErrorTypeLabel(errorType)}
        </Tag>
      ),
    },
    {
      title: t("status"),
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (status: string) => (
        <Tag color={getStatusColor(status)} className="text-xs">
          {t(status)}
        </Tag>
      ),
    },
    {
      title: t("reportTime"),
      dataIndex: "timestamp",
      key: "timestamp",
      width: 140,
      render: (timestamp: number) => (
        <span className="text-xs">{formatTimestamp(timestamp, "date")}</span>
      ),
    },
    {
      title: t("reportActions"),
      key: "actions",
      width: 80,
      render: (record: VideoErrorReport) => (
        <Button
          type="text"
          size="small"
          icon={<EyeOutlined />}
          onClick={() => handleViewDetails(record)}
        >
          {t("viewDetails")}
        </Button>
      ),
    },
  ];

  // 桌面端渲染函数
  const renderDesktopView = () => {
    if (reports.length === 0 && !loading) {
      return (
        <div className="h-full flex flex-col p-4 md:p-6">
          <Card
            className="flex-grow overflow-hidden shadow-sm dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700"
            title={
              <div className="flex justify-between items-center">
                <span>{t("videoErrorReports")}</span>
                <Button
                  type="primary"
                  onClick={fetchReports}
                  icon={<ReloadOutlined />}
                  loading={loading}
                >
                  {t("refresh")}
                </Button>
              </div>
            }
            bodyStyle={{ height: "calc(100% - 57px)", padding: "24px" }}
          >
            <div className="h-full flex items-center justify-center">
              <Empty
                image={
                  <ExclamationCircleOutlined
                    style={{ fontSize: 64, color: "#d9d9d9" }}
                  />
                }
                description={
                  <span className="text-gray-500 dark:text-gray-400">
                    {t("noVideoErrorReportsYet")}
                  </span>
                }
              />
            </div>
          </Card>
        </div>
      );
    }

    return (
      <div className="h-full flex flex-col p-4 md:p-6">
        <Card
          className="flex-grow overflow-hidden shadow-sm dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700"
          title={
            <div className="flex justify-between items-center">
              <span>
                {t("videoErrorReports")} ({reports.length})
              </span>
              <Button
                type="primary"
                onClick={fetchReports}
                icon={<ReloadOutlined />}
                loading={loading}
              >
                {t("refresh")}
              </Button>
            </div>
          }
          bodyStyle={{ height: "calc(100% - 57px)", padding: 0 }}
        >
          <div className="h-full overflow-auto p-4">
            <Table
              columns={columns}
              dataSource={reports}
              rowKey="id"
              loading={loading}
              scroll={{ x: 800 }}
              size="large"
            />
          </div>
        </Card>
      </div>
    );
  };

  return (
    <>
      <div className="h-full">{renderDesktopView()}</div>


      {/* Detail Modal - 移动端优化 */}
      <Modal
        title={
          <div className="flex items-center">
            <span className="text-lg mr-2">⚠️</span>
            <span>{t("errorReportDetails")}</span>
          </div>
        }
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          <Button
            key="close"
            onClick={() => setDetailModalVisible(false)}
            className="w-full md:w-auto"
            size="large"
          >
            {t("closeModal")}
          </Button>,
        ]}
        width="90%"
        style={{ maxWidth: 700 }}
        className="mobile-modal"
      >
        {selectedReport && (
          <div className="pt-4">
            {/* 移动端优化的详情显示 */}
            <div className="space-y-4">
              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                <h3 className="text-sm font-medium text-gray-900 dark:text-white mb-3">
                  {t("basicInfo")}
                </h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      {t("reportId")}:
                    </span>
                    <span className="text-gray-900 dark:text-white font-mono text-xs">
                      {selectedReport.id}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      {t("status")}:
                    </span>
                    <Tag
                      color={getStatusColor(selectedReport.status)}
                      className="text-xs"
                    >
                      {t(selectedReport.status)}
                    </Tag>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      {t("errorType")}:
                    </span>
                    <Tag color="blue" className="text-xs">
                      {getErrorTypeLabel(selectedReport.errorType)}
                    </Tag>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      {t("reportTime")}:
                    </span>
                    <span className="text-gray-900 dark:text-white text-xs">
                      {formatTimestamp(selectedReport.timestamp, "locale")}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                <h3 className="text-sm font-medium text-gray-900 dark:text-white mb-3">
                  {t("videoInfo")}
                </h3>
                <div className="space-y-2 text-sm">
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">
                      {t("channelName")}:
                    </span>
                    <p className="text-gray-900 dark:text-white mt-1">
                      {selectedReport.channelName}
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">
                      {t("videoTitle")}:
                    </span>
                    <p className="text-gray-900 dark:text-white mt-1">
                      {selectedReport.videoTitle}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <div>
                      <span className="text-gray-600 dark:text-gray-400 text-xs">
                        {t("channelId")}:
                      </span>
                      <p className="text-gray-900 dark:text-white font-mono text-xs mt-1">
                        {selectedReport.channelId}
                      </p>
                    </div>
                    <div>
                      <span className="text-gray-600 dark:text-gray-400 text-xs">
                        {t("videoId")}:
                      </span>
                      <p className="text-gray-900 dark:text-white font-mono text-xs mt-1">
                        {selectedReport.videoId}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                <h3 className="text-sm font-medium text-gray-900 dark:text-white mb-3">
                  {t("reportDescription")}
                </h3>
                <div className="bg-white dark:bg-gray-800 rounded-lg p-3">
                  <p className="text-sm text-gray-900 dark:text-white whitespace-pre-wrap">
                    {selectedReport.description}
                  </p>
                </div>
              </div>

              {selectedReport.adminResponse && (
                <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
                  <h3 className="text-sm font-medium text-blue-900 dark:text-blue-400 mb-3">
                    {t("adminResponse")}
                  </h3>
                  <div className="bg-white dark:bg-gray-800 rounded-lg p-3">
                    <p className="text-sm text-blue-900 dark:text-blue-400 whitespace-pre-wrap">
                      {selectedReport.adminResponse}
                    </p>
                  </div>
                </div>
              )}

              {selectedReport.resolvedAt && (
                <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-green-900 dark:text-green-400">
                      {t("resolvedAt")}:
                    </span>
                    <span className="text-sm text-green-900 dark:text-green-400">
                      {formatTimestamp(selectedReport.resolvedAt, "locale")}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};

export default UserVideoErrorReports;
