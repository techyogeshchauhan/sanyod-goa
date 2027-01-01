import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { VideoSummary } from '@shared/types/video';

/**
 * In place of the player when its file cannot be loaded: no connection, or a new version of the site since the page
 * was opened. Without this the whole page would give way to an error page.
 */
export function PlayerMissing({ video, onClose }: { video: VideoSummary | null; onClose: () => void }) {
  const { t } = useTranslation('videos');
  const { t: tc } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (video) dialog.current?.showModal();
    else dialog.current?.close();
  }, [video]);
  return (
    <dialog
      ref={dialog}
      className="satsang-dialog is-small"
      aria-labelledby="player-missing"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <p id="player-missing" className="player-message">
        {t('player.failed')}
      </p>
      <div className="player-choice">
        <button type="button" className="player-go" onClick={() => window.location.reload()}>
          <i className="fas fa-redo" aria-hidden="true" /> {t('player.retry')}
        </button>
        <button type="button" onClick={onClose}>
          {tc('close')}
        </button>
      </div>
    </dialog>
  );
}
