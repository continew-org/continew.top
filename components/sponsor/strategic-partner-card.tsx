import { ExternalLink, Handshake } from 'lucide-react';
import { sponsorLink, sponsorLogoUrl, type Companion } from '@/lib/sponsors';
import { cardHover } from '@/components/site-primitives';
import { cn } from '@/lib/cn';
import { focusRing, siteType } from '@/lib/site-design';

/** 开源合作伙伴网格：1 席占满、2 席均分、3 席横向平铺，不靠固定列数留空位。 */
export const strategicPartnerGrid =
  'grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]';

function PartnerVisual({ companion }: Readonly<{ companion: Companion }>) {
  const className = 'size-14 shrink-0 rounded-xl sm:size-16';

  if (companion.logo) {
    return (
      <span
        className={cn(
          className,
          'flex items-center justify-center border border-fd-border bg-white p-2.5 shadow-sm',
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sponsorLogoUrl(companion.logo)}
          alt=""
          aria-hidden
          loading="lazy"
          className="size-full object-contain"
        />
      </span>
    );
  }

  if (companion.avatar) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={companion.avatar}
        alt=""
        aria-hidden
        loading="lazy"
        className={cn(className, 'border border-fd-border object-cover shadow-sm')}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        className,
        'flex items-center justify-center bg-[var(--cn-brand-soft)] text-lg font-semibold text-[var(--cn-brand)]',
      )}
    >
      {companion.name.slice(0, 1)}
    </span>
  );
}

/** 开源合作伙伴的专属宽卡：支持页名录与首页共用，身份以轻量徽章跟在姓名与状态点之后。 */
export function StrategicPartnerCard({
  companion,
  className,
}: Readonly<{
  companion: Companion;
  className?: string;
}>) {
  const href = sponsorLink(companion, 'sponsor');
  const content = (
    <>
      <span
        aria-hidden
        className="pointer-events-none absolute -right-9 -top-12 size-28 rounded-full border border-[var(--cn-brand-line)]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -right-1 -top-7 size-20 rounded-full border border-blue-400/20"
      />

      <div className="relative z-10 flex items-center gap-4 sm:gap-5">
        <PartnerVisual companion={companion} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className={cn('break-words text-fd-foreground', siteType.cardTitle)}>
              {companion.name}
            </h3>
            {companion.active && (
              <span
                title="持续支持中"
                aria-label="持续支持中"
                className="size-2 shrink-0 rounded-full bg-teal-500 shadow-[0_0_0_3px_color-mix(in_oklab,#14b8a6_12%,transparent)]"
              />
            )}
            <span className="inline-flex items-center gap-1 rounded-full border border-fd-border bg-fd-muted/30 px-2 py-0.5 text-xs leading-4 text-fd-muted-foreground">
              <Handshake className="size-3 text-[var(--cn-brand)]" aria-hidden />
              开源合作伙伴
            </span>
          </div>
          {companion.description && (
            <p className={cn('mt-1.5 text-fd-muted-foreground', siteType.compact)}>
              {companion.description}
            </p>
          )}
        </div>
        {href && (
          <ExternalLink
            className="mt-0.5 size-3.5 shrink-0 text-fd-muted-foreground/50 transition-colors group-hover:text-fd-foreground"
            aria-hidden
          />
        )}
      </div>
    </>
  );

  const cardClass = cn(
    'group relative block overflow-hidden rounded-xl border border-fd-border bg-fd-card p-5 sm:p-6',
    href && cn(cardHover, focusRing),
    className,
  );

  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cardClass}>
      {content}
      <span className="sr-only">（在新窗口打开）</span>
    </a>
  ) : (
    <div className={cardClass}>{content}</div>
  );
}
