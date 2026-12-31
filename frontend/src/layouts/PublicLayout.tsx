import { useEffect } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { LanguageLinks } from '@/components/common/LanguageLinks';
import { Seo } from '@/components/common/Seo';
import { AnnouncementBar } from '@/components/layout/AnnouncementBar';
import { BackToTop } from '@/components/layout/BackToTop';
import { Footer } from '@/components/layout/Footer';
import { NavBar } from '@/components/layout/NavBar';
import { useReveal } from '@/components/ui';
import '@/styles/spiritual.css';

/**
 * In-page links (<a href="#section">): the router treats a hash change as a navigation and
 * ScrollRestoration puts the page back where it was, so the browser's own jump never shows.
 * Scroll to the target ourselves and update the address without a router navigation.
 */
function useInPageLinks() {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.('a[href^="#"]');
      const id = link?.getAttribute('href')?.slice(1);
      if (!id || link?.hasAttribute('data-bs-toggle')) return;
      const target = document.getElementById(decodeURIComponent(id));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: 'auto', block: 'start' });
      window.history.replaceState(window.history.state, '', `#${id}`);
    }
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
}

/** Shared shell of every public page: header, page, footer. */
export function PublicLayout() {
  const { pathname } = useLocation();
  useReveal();
  useInPageLinks();
  return (
    <>
      <Seo />
      <LanguageLinks />
      <AnnouncementBar />
      <NavBar />
      <main id="main" data-section={pathname.split('/')[1]}>
        <Outlet />
      </main>
      <Footer />
      <BackToTop />
      <ScrollRestoration />
    </>
  );
}
