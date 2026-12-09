import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getPublishedWebsiteContent } from '../api.js';

export const DEFAULT_WEBSITE_CONTENT = {
  brand: {
    businessName: 'Ecomerince Store',
    tagline: '',
    logoUrl: '/images/logo-white.png',
    mobileLogoUrl: '/images/mobile-logo-white.png',
    faviconUrl: '/images/logo.png'
  },
  navigation: [{ label: 'Home', href: '/', enabled: true }, { label: 'Support', href: '/support', enabled: true }],
  homepage: {
    announcementEnabled: false,
    announcement: '',
    bannerEnabled: false,
    bannerTitle: '',
    bannerText: '',
    bannerImage: '',
    primaryButtonLabel: 'Shop now',
    primaryButtonHref: '/',
    featuredTitle: 'Products',
    sectionOrder: ['banner', 'products']
  },
  pages: {
    about: { title: 'About Us', body: '' },
    contact: { title: 'Contact Us', body: '' },
    faq: { title: 'Frequently Asked Questions', body: '' },
    terms: { title: 'Terms and Conditions', body: '' },
    privacy: { title: 'Privacy Policy', body: '' }
  },
  footer: {
    text: 'Thank you for shopping with us.',
    supportEmail: 'support@ecomerince.local',
    supportPhone: '',
    copyright: 'Ecomerince Store',
    links: [{ label: 'About Us', href: '/pages/about' }, { label: 'Contact Us', href: '/pages/contact' }],
    socialLinks: []
  },
  appearance: { primaryColor: '#00bfa6', accentColor: '#243b53', theme: 'light', font: 'system' }
};

const WebsiteContentContext = createContext(DEFAULT_WEBSITE_CONTENT);

export function WebsiteContentProvider({ children }) {
  const [content, setContent] = useState(DEFAULT_WEBSITE_CONTENT);
  const refresh = useCallback(async () => {
    try {
      const response = await getPublishedWebsiteContent();
      if (response?.content) setContent(response.content);
    } catch {
      // The storefront keeps its safe defaults while the backend is unavailable.
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const icon = document.querySelector('link[rel="icon"]');
    if (icon && content.brand?.faviconUrl) icon.href = content.brand.faviconUrl;
  }, [content.brand?.faviconUrl]);

  return (
    <WebsiteContentContext.Provider value={{ ...content, refresh }}>
      {children}
    </WebsiteContentContext.Provider>
  );
}

export function useWebsiteContent() {
  return useContext(WebsiteContentContext);
}
