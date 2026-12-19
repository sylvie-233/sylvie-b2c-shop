import { cn } from '@sylvie/ui';

export interface MemberAvatarProps {
  url?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
}

/** 会员头像：有图显示图片，无图显示昵称首字渐变占位。 */
export function MemberAvatar({ url, name, size = 36, className }: MemberAvatarProps) {
  const initial = (name || '会').trim().charAt(0).toUpperCase() || '会';
  const style = { width: size, height: size };

  if (url) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        style={style}
        className={cn('shrink-0 rounded-full object-cover ring-1 ring-ink-200', className)}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={style}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 font-semibold text-white ring-1 ring-brand-200',
        size >= 56 ? 'text-lg' : 'text-xs',
        className,
      )}
    >
      {initial}
    </span>
  );
}

export default MemberAvatar;
