import React from "react";

interface TimerProps {
  time: number;
  isRunning: boolean;
}

const Timer: React.FC<TimerProps> = ({ time, isRunning }) => {
  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    return `${hours.toString().padStart(2, "0")}:${minutes
      .toString()
      .padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}`;
  };

  return (
    <div className={`glass-timer ml-4 ${isRunning ? "glass-timer-running" : ""}`}>
      <span className={`glass-timer-dot ${isRunning ? "" : "glass-timer-dot-paused"}`} />
      <span className="tabular-nums text-sm font-semibold text-gray-800 dark:text-gray-100">{formatTime(time)}</span>
    </div>
  );
};

export default Timer;
