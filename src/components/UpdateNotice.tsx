import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';

const hour = 60 * 60 * 1000;

/** Offers a new version, and never restarts the app in the middle of something. */
export function UpdateNotice() {
  const { t } = useTranslation();
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_address, registration) => {
      if (registration) {
        window.setInterval(() => void registration.update().catch(() => undefined), hour);
      }
    },
    onRegisterError: (error: unknown) => console.error(error),
  });
  if (!ready) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-40 mx-auto flex w-fit max-w-[92vw] animate-rise items-center gap-4 rounded-2xl bg-[#171b45] py-2 ps-5 pe-2 font-medium text-white shadow-float"
    >
      {t('common.update')}
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="min-h-12 rounded-xl bg-white px-4 font-semibold text-[#171b45]"
      >
        {t('common.reload')}
      </button>
    </div>
  );
}
