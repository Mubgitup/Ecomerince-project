import { Link, useParams } from 'react-router';
import { Header } from '../component/header.jsx';
import { useWebsiteContent } from '../context/WebsiteContentContext.jsx';
import './WebsiteInfoPage.css';

const FONT_STACKS = {
  system: 'system-ui, sans-serif',
  arial: 'Arial, sans-serif',
  georgia: 'Georgia, serif',
  trebuchet: 'Trebuchet MS, sans-serif'
};

export function WebsiteInfoPage() {
  const { slug = 'about' } = useParams();
  const content = useWebsiteContent();
  const page = content.pages?.[slug];

  if (!page) {
    return (
      <main className="website-info-page">
        <h1>Page not found</h1>
        <Link to="/">Return to the store</Link>
      </main>
    );
  }

  return (
    <div
      className={`website-public-page theme-${content.appearance?.theme || 'light'}`}
      style={{
        '--brand-primary': content.appearance?.primaryColor || '#00bfa6',
        '--brand-accent': content.appearance?.accentColor || '#243b53',
        fontFamily: FONT_STACKS[content.appearance?.font] || FONT_STACKS.system
      }}
    >
      <Header />
      <main className="website-info-page">
        <h1>{page.title}</h1>
        <div className="website-info-body">{page.body || 'This page has not been published yet.'}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function SiteFooter() {
  const content = useWebsiteContent();
  const footer = content.footer || {};

  return (
    <footer className="site-footer">
      <div>
        <strong>{content.brand?.businessName || 'Ecomerince Store'}</strong>
        {footer.text && <p>{footer.text}</p>}
        {footer.supportEmail && <p><a href={`mailto:${footer.supportEmail}`}>{footer.supportEmail}</a></p>}
        {footer.supportPhone && <p>{footer.supportPhone}</p>}
      </div>
      <nav aria-label="Footer links">
        {(footer.links || []).map((link) => <Link key={`${link.href}-${link.label}`} to={link.href}>{link.label}</Link>)}
        {(footer.socialLinks || []).map((link) => (
          <a key={`${link.href}-${link.label}`} href={link.href} target="_blank" rel="noreferrer">{link.label}</a>
        ))}
      </nav>
      <small>© {new Date().getFullYear()} {footer.copyright || content.brand?.businessName}</small>
    </footer>
  );
}
