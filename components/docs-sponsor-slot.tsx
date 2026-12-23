import Link from 'next/link';
import { Handshake, HeartHandshake } from 'lucide-react';
import { getActiveStrategic, sponsorLink, sponsorLogoUrl } from '@/lib/sponsors';
import { cn } from '@/lib/cn';
import { focusRing } from '@/lib/site-design';

/**
 * 文档与博客目录区的支持入口（桌面侧栏底部、移动端目录弹层/目录下方）。
 *
 * 有开源合作伙伴时，整块换成伙伴卡（优先横向品牌标，缺省回落到图标 + 名称），
 * 让约定的常驻展示位成为主角；没有合作伙伴时才显示通用支持提示。
 */
export function DocsSponsorSlot() {
  const sponsors = getActiveStrategic();

  if (sponsors.length === 0) {
    return (
      <aside className="mt-4 shrink-0 border-t border-fd-border pt-4" aria-label="支持 ContiNew">
        <Link
          href="/sponsor"
          className={cn('group block rounded-xl border border-fd-border bg-fd-card p-3 transition-colors hover:border-[var(--cn-brand-line)] hover:bg-fd-accent/30', focusRing)}
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-fd-foreground">
            <HeartHandshake
              className="size-4 text-[var(--cn-brand)] transition-transform motion-safe:group-hover:scale-105"
              aria-hidden
            />
            支持 ContiNew
          </span>
          <span className="mt-2 block text-xs leading-relaxed text-fd-muted-foreground">
            你的支持用于持续维护项目、文档与在线演示。
          </span>
          <span className="mt-2 block text-xs font-medium text-[var(--cn-brand)]">
            了解支持方式 →
          </span>
        </Link>
      </aside>
    );
  }

  return (
    <aside className="mt-4 shrink-0 border-t border-fd-border pt-4" aria-label="开源合作伙伴">
      <div className="rounded-xl border border-fd-border bg-fd-card">
        <p className="flex items-center gap-1.5 border-b border-fd-border/60 px-3 py-2 text-xs font-medium text-fd-muted-foreground">
          <Handshake className="size-3.5 text-[var(--cn-brand)]" aria-hidden />
          开源合作伙伴
        </p>

        <ul className="divide-y divide-fd-border/60">
          {sponsors.map((sponsor) => {
            const href = sponsorLink(sponsor, 'docs');
            const tooltip = sponsor.description
              ? `${sponsor.name}：${sponsor.description}`
              : sponsor.name;
            const body = sponsor.wordmark ? (
              <>
                <span className="flex w-full items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sponsorLogoUrl(sponsor.wordmark)}
                    alt={sponsor.name}
                    loading="lazy"
                    className="h-10 w-auto max-w-full object-contain dark:brightness-0 dark:invert"
                  />
                </span>
                {sponsor.description && (
                  <span className="sr-only">：{sponsor.description}</span>
                )}
              </>
            ) : (
              <>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-fd-border bg-white p-1.5">
                  {sponsor.logo ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={sponsorLogoUrl(sponsor.logo)}
                      alt=""
                      aria-hidden
                      loading="lazy"
                      className="size-full object-contain"
                    />
                  ) : (
                    <span className="text-xs font-semibold text-[var(--cn-brand)]">
                      {sponsor.name.slice(0, 1)}
                    </span>
                  )}
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-1 text-sm font-medium leading-5 text-fd-foreground transition-colors group-hover:text-[var(--cn-brand)]">
                  <span className="truncate">{sponsor.name}</span>
                  {sponsor.description && (
                    <span className="sr-only">：{sponsor.description}</span>
                  )}
                </span>
              </>
            );
            const rowClass =
              'group flex items-center gap-2.5 px-3 py-3 transition-colors hover:bg-fd-accent/30';

            return (
              <li key={sponsor.name}>
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={tooltip}
                    className={cn(rowClass, focusRing)}
                  >
                    {body}
                    <span className="sr-only">（在新窗口打开）</span>
                  </a>
                ) : (
                  <div title={tooltip} className={rowClass}>
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <Link
        href="/sponsor"
        className={cn('mt-1 flex min-h-11 items-center px-3 text-xs text-fd-muted-foreground transition-colors hover:text-fd-foreground', focusRing)}
      >
        了解支持方式 →
      </Link>
    </aside>
  );
}
