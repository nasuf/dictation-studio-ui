import React from "react";
import { Link } from "react-router-dom";
import { Channel } from "@/utils/type";

// The video's channel, shown above its title: the logo and name in a small glass pill that leads
// back to the channel's video list
const ChannelBadge: React.FC<{ channel: Channel }> = ({ channel }) => (
  <Link
    to={`/dictation/video/${channel.id}`}
    title={channel.name}
    className="channel-badge glass inline-flex max-w-full items-center gap-2 h-7 pl-1 pr-3 rounded-full text-xs font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
  >
    {channel.image_url ? (
      <img
        src={channel.image_url}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className="w-5 h-5 flex-shrink-0 rounded-full object-cover ring-1 ring-black/5 dark:ring-white/15"
      />
    ) : (
      <span className="w-5 h-5 flex-shrink-0 rounded-full bg-indigo-500/20" aria-hidden />
    )}
    <span className="truncate">{channel.name}</span>
  </Link>
);

export default ChannelBadge;
