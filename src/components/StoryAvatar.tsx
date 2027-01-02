import type { ReactNode } from 'react';

type Props = {
  avatarUrl: string | null;
  /** Shimmering neon ring: the person has an active story. */
  story: boolean;
  /** The person is streaming right now: brighter neon ring and a LIVE badge. */
  live?: boolean | undefined;
  /** Tailwind size classes of the whole circle, ring included. */
  className?: string | undefined;
  /** Classes of the inner picture, used when there is no story ring. */
  plainClassName?: string | undefined;
  children?: ReactNode | undefined;
};

/** Round avatar; with `story` it sits inside a flowing cyan-pink neon ring, with `live` inside a hot neon ring with a LIVE badge. */
export default function StoryAvatar({ avatarUrl, story, live = false, className = 'h-14 w-14', plainClassName = 'bg-neutral-700', children }: Props) {
  const picture = avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : children;
  if (live) {
    return (
      <span data-live="true" className={`relative block ${className}`}>
        <span className="live-ring block h-full w-full rounded-full p-[3px]">
          <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-black bg-neutral-700">{picture}</span>
        </span>
        <span className="live-badge absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-sm px-1.5 text-[9px] font-black leading-4 tracking-wide text-white ring-2 ring-black">LIVE</span>
      </span>
    );
  }
  if (!story) {
    return <span data-story="false" className={`flex items-center justify-center overflow-hidden rounded-full ${plainClassName} ${className}`}>{picture}</span>;
  }
  return (
    <span data-story="true" className={`story-ring block rounded-full p-[3px] ${className}`}>
      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-black bg-neutral-700">{picture}</span>
    </span>
  );
}
