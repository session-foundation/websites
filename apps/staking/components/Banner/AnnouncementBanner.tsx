import { Banner } from '@session/ui/components/Banner';
import Link from 'next/link';

const ANNOUNCEMENT = {
  text: 'Session is joining the Interfold ecosystem',
  linkText: 'Read more',
  url: 'https://getsession.org/blog/session-is-joining-the-interfold-ecosystem',
};

export default function AnnouncementBanner() {
  return (
    <Banner>
      <span>
        {ANNOUNCEMENT.text}{' '}
        <Link
          className="font-medium underline"
          href={ANNOUNCEMENT.url}
          referrerPolicy="no-referrer"
          target="_blank"
        >
          {ANNOUNCEMENT.linkText}
        </Link>
      </span>
    </Banner>
  );
}
