import { PLANS } from '@/lib/plans';
import { PLAN_IDS, SITE, siteUrl } from './site';

/** schema.org data. Facts only: no ratings, reviews, customer counts or awards. */
export function organizationLd(withContext = false) {
  const url = siteUrl();
  return {
    ...(withContext ? { '@context': 'https://schema.org' } : {}),
    '@type': 'Organization', '@id': `${url}/#org`, name: SITE.name, url, slogan: SITE.tagline, description: SITE.description,
    contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', url: `${url}/contact` },
  };
}

export function softwareApplicationLd(withContext = true) {
  const url = siteUrl();
  return {
    ...(withContext ? { '@context': 'https://schema.org' } : {}),
    '@type': 'SoftwareApplication',
    name: SITE.name,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web browser',
    url,
    description: SITE.description,
    publisher: { '@id': `${url}/#org` },
    offers: PLAN_IDS.map((id) => {
      const p = PLANS[id];
      return {
        '@type': 'Offer', name: p.name, price: p.priceEur.toFixed(2), priceCurrency: 'EUR', url: `${url}/pricing`,
        description: `${p.audience}. ${p.maxSites} site${p.maxSites === 1 ? '' : 's'}, ${p.scansPerMonth} scans per month, up to ${p.scan.maxPages} pages per scan.${p.priceEur > 0 ? ' Introductory monthly price, excluding VAT.' : ''}`,
        ...(p.priceEur > 0 ? { priceSpecification: { '@type': 'UnitPriceSpecification', price: p.priceEur.toFixed(2), priceCurrency: 'EUR', unitCode: 'MON', valueAddedTaxIncluded: false } } : {}),
      };
    }),
  };
}

export function homeLd() {
  const url = siteUrl();
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organizationLd(),
      { '@type': 'WebSite', '@id': `${url}/#site`, name: SITE.name, url, publisher: { '@id': `${url}/#org` } },
      softwareApplicationLd(false),
    ],
  };
}

/** FAQPage for a list of questions shown in full on the page (answers are plain text). */
export function faqLd(items: Array<{ q: string; a: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a } })),
  };
}
