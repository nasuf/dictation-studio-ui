import React from "react";
import { useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { ArrowRightOutlined, LockOutlined } from "@ant-design/icons";
import { RootState } from "@/redux/store";
import { setIsLoginModalVisible } from "@/redux/userSlice";
import { fallbackThumbnail, thumbnailUrl, WIDE_THUMBNAIL } from "@/utils/image";

// Shown in place of the dictation page to signed-out visitors: they may browse the video lists,
// but dictating a video needs an account
const SignInGate: React.FC = () => {
  const { videoId } = useParams<{ videoId: string }>();
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const videoName = useSelector((state: RootState) => state.navigation.videoName);

  return (
    <div className="h-full flex items-center justify-center p-4">
      <div className="glass glass-card w-full max-w-md rounded-3xl overflow-hidden">
        <div className="relative aspect-video bg-gray-200 dark:bg-gray-800">
          <img
            src={thumbnailUrl(videoId ?? "", WIDE_THUMBNAIL)}
            onError={fallbackThumbnail(videoId ?? "", WIDE_THUMBNAIL)}
            alt=""
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/35 backdrop-blur-[2px]">
            <span className="w-14 h-14 rounded-full flex items-center justify-center bg-white/20 border border-white/40 backdrop-blur-md text-white text-2xl">
              <LockOutlined />
            </span>
          </div>
        </div>
        <div className="p-6 text-center">
          {videoName && (
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white line-clamp-2 mb-2">{videoName}</h2>
          )}
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("signInToDictate")}</p>
          <button
            type="button"
            onClick={() => dispatch(setIsLoginModalVisible(true))}
            className="glass-btn glass-btn-accent mt-5 !h-11 !px-6 gap-2"
          >
            {t("signIn")} / {t("signUp")}
            <ArrowRightOutlined />
          </button>
        </div>
      </div>
    </div>
  );
};

export default SignInGate;
