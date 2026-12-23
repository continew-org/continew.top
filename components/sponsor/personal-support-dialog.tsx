'use client';

import { useEffect, useRef, useState } from 'react';
import { Heart, X } from 'lucide-react';
import { Button } from '@/components/site-actions';
import { useBackdropDismiss } from '@/components/use-dialog-events';

const QR_CODES = [
  { src: '/images/qrcode/wxpay.webp', label: '微信' },
  { src: '/images/qrcode/zfbpay.webp', label: '支付宝' },
];

export function PersonalSupportDialog({
  className,
  label = '去支持',
}: Readonly<{ className?: string; label?: string }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useBackdropDismiss(ref, () => setOpen(false));

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) dialog.showModal();
    else dialog.close();
  }, [open]);

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)} className={className}>
        <Heart className="size-4" aria-hidden />
        {label}
      </Button>

      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        aria-label="支持 ContiNew"
        className="m-auto max-h-[90vh] w-[min(92vw,560px)] overflow-y-auto rounded-2xl border border-fd-border bg-fd-card p-6 text-left text-fd-foreground shadow-2xl backdrop:bg-black/60"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">支持 ContiNew</h2>
            <p className="mt-1 text-sm leading-relaxed text-fd-muted-foreground">
              选择微信或支付宝扫码支持项目持续维护。
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setOpen(false)}
            aria-label="关闭"
            className="text-fd-muted-foreground hover:text-fd-foreground"
          >
            <X className="size-4" aria-hidden />
          </Button>
        </div>

        <div className="mt-5 flex flex-col items-center justify-center gap-5 sm:flex-row sm:items-start">
          {QR_CODES.map((code) => (
            <div key={code.src} className="flex flex-col items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={code.src}
                alt={`Charles 的${code.label}赞赏码`}
                className="w-44 rounded-lg border border-fd-border sm:w-52"
              />
              <span className="text-xs font-medium leading-5 text-fd-muted-foreground">
                {code.label}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-4 text-center text-sm leading-6 text-fd-muted-foreground">
          用另一台设备扫码，或保存图片后在应用内识别。需要进入支持者名录时，可在交流群或 GitHub 告知我们。
        </p>
      </dialog>
    </>
  );
}
