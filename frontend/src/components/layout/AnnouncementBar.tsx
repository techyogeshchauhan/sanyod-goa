import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { settingsApi } from '@/api/catalog';

const STORE_KEY = 'sanyod.notice';

/** The bar itself; the admin panel shows it as a preview. */
export function Notice({ text, link, close }: { text: string; link?: ReactNode; close?: ReactNode }) {
  return (
    <div className="site-notice">
      <p>
        {text} {link}
      </p>
      {close}
    </div>
  );
}

function readClosed(): string | null {
  try {
    return window.localStorage.getItem(STORE_KEY);
  } catch {
    return null; // storage switched off
  }
}

/** Message written in the admin panel, on top of every page. Once closed it stays closed until it is changed. */
export function AnnouncementBar() {
  const { t } = useTranslation('layout');
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: settingsApi.public });
  const [closed, setClosed] = useState(readClosed);
  const notice = settings?.announcement;
  if (!notice || notice.id === closed) return null;

  function close(id: string) {
    setClosed(id);
    try {
      window.localStorage.setItem(STORE_KEY, id);
    } catch {
      // Closed for this visit only.
    }
  }

  const isPage = notice.linkUrl.startsWith('/');
  return (
    <aside aria-label={t('announcement.label')}>
      <Notice
        text={notice.text}
        link={
          notice.linkUrl &&
          (isPage ? (
            <Link to={notice.linkUrl}>{notice.linkText}</Link>
          ) : (
            <a href={notice.linkUrl} target="_blank" rel="noopener">
              {notice.linkText}
            </a>
          ))
        }
        close={
          <button type="button" aria-label={t('announcement.close')} onClick={() => close(notice.id)}>
            <i className="fas fa-times" aria-hidden="true"></i>
          </button>
        }
      />
    </aside>
  );
}
