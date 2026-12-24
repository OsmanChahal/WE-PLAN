import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from './ui';

/**
 * A panel that slides up from the bottom. It uses the browser's own dialog, which keeps
 * the keyboard and screen readers inside it, and closes with Escape or Android's back.
 */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[92dvh] w-full max-w-md overflow-hidden rounded-t-[2rem] bg-page p-0 shadow-float backdrop:animate-fade backdrop:bg-[#0b0c1d]/55 open:flex open:animate-rise open:flex-col"
    >
      <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-2">
        <h2 id={titleId} className="text-xl font-bold">
          {title}
        </h2>
        <IconButton label={t('common.close')} onClick={onClose}>
          <X className="size-5" aria-hidden="true" />
        </IconButton>
      </div>
      <div className="overflow-y-auto overscroll-contain px-6 pt-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        {children}
      </div>
    </dialog>
  );
}
