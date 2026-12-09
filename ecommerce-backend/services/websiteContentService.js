import { WebsiteContentState } from '../models/index.js';

export const DEFAULT_WEBSITE_CONTENT = {
  brand: {
    businessName: 'Ecomerince Store',
    tagline: '',
    logoUrl: '/images/logo-white.png',
    mobileLogoUrl: '/images/mobile-logo-white.png',
    faviconUrl: '/images/logo.png'
  },
  navigation: [
    { label: 'Home', href: '/', enabled: true },
    { label: 'Support', href: '/support', enabled: true }
  ],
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
  appearance: {
    primaryColor: '#00bfa6',
    accentColor: '#243b53',
    theme: 'light',
    font: 'system'
  }
};

export async function ensureWebsiteContentState() {
  await WebsiteContentState.findOrCreate({
    where: { contentKey: 'main' },
    defaults: {
      contentKey: 'main',
      draftContent: DEFAULT_WEBSITE_CONTENT,
      publishedContent: DEFAULT_WEBSITE_CONTENT,
      version: 0
    }
  });
}

const allowedFonts = new Set(['system', 'arial', 'georgia', 'trebuchet']);
const allowedThemes = new Set(['light', 'dark']);
const allowedPageSlugs = ['about', 'contact', 'faq', 'terms', 'privacy'];

function text(value, maxLength, fieldName, { required = false } = {}) {
  if (typeof value !== 'string') throw new Error(`${fieldName} must be text.`);
  const clean = value.trim();
  if (required && !clean) throw new Error(`${fieldName} is required.`);
  if (clean.length > maxLength) throw new Error(`${fieldName} must be ${maxLength} characters or fewer.`);
  return clean;
}

function internalPath(value, fieldName) {
  const path = text(value, 240, fieldName, { required: true });
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\u0000-\u001f]/.test(path)) {
    throw new Error(`${fieldName} must be a local website path beginning with one slash.`);
  }
  return path;
}

function imagePath(value, fieldName, optional = false) {
  const path = text(value || '', 300, fieldName);
  if (optional && !path) return '';
  if (!/^\/images\/(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9_./-]+\.(?:jpg|jpeg|png|webp)$/i.test(path)) {
    throw new Error(`${fieldName} must point to a JPG, PNG, or WEBP image under /images.`);
  }
  return path;
}

function linkList(value, fieldName, { external = false, max = 10, allowEnabled = false } = {}) {
  if (!Array.isArray(value) || value.length > max) throw new Error(`${fieldName} must contain at most ${max} links.`);
  return value.map((entry, index) => {
    const label = text(entry?.label, 60, `${fieldName}[${index}].label`, { required: true });
    let href;
    if (external) {
      href = text(entry?.href, 400, `${fieldName}[${index}].href`, { required: true });
      if (!/^https:\/\//i.test(href)) throw new Error(`${fieldName}[${index}].href must use HTTPS.`);
    } else {
      href = internalPath(entry?.href, `${fieldName}[${index}].href`);
    }
    return allowEnabled
      ? { label, href, enabled: entry?.enabled !== false }
      : { label, href };
  });
}

export function validateWebsiteContent(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Website content must be an object.');
  const brand = value.brand || {};
  const homepage = value.homepage || {};
  const footer = value.footer || {};
  const appearance = value.appearance || {};
  const pages = value.pages || {};
  const primaryColor = text(appearance.primaryColor, 7, 'Primary color', { required: true });
  const accentColor = text(appearance.accentColor, 7, 'Accent color', { required: true });
  if (!/^#[0-9a-f]{6}$/i.test(primaryColor) || !/^#[0-9a-f]{6}$/i.test(accentColor)) {
    throw new Error('Appearance colors must be six digit hexadecimal colors.');
  }
  if (!allowedFonts.has(appearance.font) || !allowedThemes.has(appearance.theme)) {
    throw new Error('Choose an approved website font and theme.');
  }
  if (typeof homepage.announcementEnabled !== 'boolean' || typeof homepage.bannerEnabled !== 'boolean') {
    throw new Error('Homepage section visibility values must be true or false.');
  }
  if (homepage.announcementEnabled && !String(homepage.announcement || '').trim()) {
    throw new Error('Add announcement text or turn the announcement section off.');
  }
  if (homepage.bannerEnabled && !String(homepage.bannerTitle || '').trim() && !String(homepage.bannerText || '').trim() && !String(homepage.bannerImage || '').trim()) {
    throw new Error('Add a banner title, message, or image before enabling the banner.');
  }
  if (!Array.isArray(homepage.sectionOrder) || homepage.sectionOrder.length !== 2 || new Set(homepage.sectionOrder).size !== 2 || !homepage.sectionOrder.every((section) => ['banner', 'products'].includes(section))) {
    throw new Error('Choose a supported homepage section order.');
  }

  const normalizedPages = {};
  for (const slug of allowedPageSlugs) {
    normalizedPages[slug] = {
      title: text(pages[slug]?.title, 120, `${slug} page title`, { required: true }),
      body: text(pages[slug]?.body, 12000, `${slug} page content`)
    };
  }

  const supportEmail = text(footer.supportEmail, 191, 'Footer support email');
  if (supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) throw new Error('Footer support email is invalid.');

  return {
    brand: {
      businessName: text(brand.businessName, 100, 'Business name', { required: true }),
      tagline: text(brand.tagline, 180, 'Tagline'),
      logoUrl: imagePath(brand.logoUrl, 'Logo image'),
      mobileLogoUrl: imagePath(brand.mobileLogoUrl, 'Mobile logo image'),
      faviconUrl: imagePath(brand.faviconUrl, 'Favicon image')
    },
    navigation: linkList(value.navigation, 'Navigation', { max: 8, allowEnabled: true }),
    homepage: {
      announcementEnabled: homepage.announcementEnabled,
      announcement: text(homepage.announcement, 180, 'Announcement'),
      bannerEnabled: homepage.bannerEnabled,
      bannerTitle: text(homepage.bannerTitle, 120, 'Homepage banner title'),
      bannerText: text(homepage.bannerText, 500, 'Homepage banner text'),
      bannerImage: imagePath(homepage.bannerImage, 'Homepage banner image', true),
      primaryButtonLabel: text(homepage.primaryButtonLabel, 50, 'Banner button label'),
      primaryButtonHref: internalPath(homepage.primaryButtonHref, 'Banner button link'),
      featuredTitle: text(homepage.featuredTitle, 100, 'Featured section title', { required: true }),
      sectionOrder: [...homepage.sectionOrder]
    },
    pages: normalizedPages,
    footer: {
      text: text(footer.text, 500, 'Footer text'),
      supportEmail,
      supportPhone: text(footer.supportPhone, 40, 'Footer phone'),
      copyright: text(footer.copyright, 160, 'Copyright text'),
      links: linkList(footer.links, 'Footer links', { max: 12 }),
      socialLinks: linkList(footer.socialLinks, 'Social links', { external: true, max: 8 })
    },
    appearance: {
      primaryColor,
      accentColor,
      theme: appearance.theme,
      font: appearance.font
    }
  };
}

export function cloneWebsiteContent(value) {
  return JSON.parse(JSON.stringify(value));
}

export function changedWebsiteSections(previous, next) {
  return Object.keys(next).filter((section) => JSON.stringify(previous?.[section]) !== JSON.stringify(next[section]));
}
