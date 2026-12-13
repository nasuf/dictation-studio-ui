import React from "react";
import { Link } from "react-router-dom";
import { Channel } from "@/utils/type";
import { smallAvatar } from "@/utils/image";

// The video's channel as a round logo beside its title, leading back to the channel's video list.
// The name shows on hover.
const ChannelBadge: React.FC<{ channel: Channel; size?: number }> = ({ channel, size = 28 }) => (
  <Link
    to={`/dictation/video/${channel.id}`}
    title={channel.name}
    aria-label={channel.name}
    className="flex-shrink-0 rounded-full transition-transform duration-200 hover:scale-105"
    style={{ width: size, height: size }}
  >
    {channel.image_url ? (
      <img
        src={smallAvatar(channel.image_url)}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className="w-full h-full rounded-full object-cover ring-1 ring-black/10 dark:ring-white/15 shadow-sm"
      />
    ) : (
      <span className="block w-full h-full rounded-full bg-indigo-500/20" aria-hidden />
    )}
  </Link>
);

export default ChannelBadge;
