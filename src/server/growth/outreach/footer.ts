/**
 * Legal footer, HTML rendering and message headers. ALL of this is produced in code from settings and stored
 * records; AI output never reaches this file.
 *
 * Every commercial email carries: the sender's trading name and person, legal name, enterprise and VAT number,
 * postal address, why the recipient received it (address, page and date it was found), the GDPR art. 14 notice link
 * (privacy notice), a visible one-click unsubscribe link and "reply STOP". Headers: List-Unsubscribe (HTTPS one-click
 * URI + mailto) and List-Unsubscribe-Post: List-Unsubscribe=One-Click (RFC 8058). No tracking of any kind.
 */
import type { GrowthConfig } from '../settings';
import { registrableDomain } from '../suppression';
import type { Language, OutboundEmail } from '../types';
import { FOOTER, fill, formatDate } from './i18n';

export const SIGNATURE_SEPARATOR = '-- ';

export interface FooterInput {
  language: Language;
  sender: GrowthConfig['sender'];
  unsubscribeUrl: string;
  domain: string;
  /** Where and when the address was found (cold outreach). Null for replies to someone who wrote to us. */
  contact: { email: string; sourceUrl: string | null; capturedOn: string } | null;
}

export function renderFooter(f: FooterInput): string {
  const t = FOOTER[f.language];
  const s = f.sender;
  const lines = [
    [s.fromName, s.tradingName].filter(Boolean).join(', '),
    fill(t.identity, { legalName: s.legalName, enterpriseNumber: s.enterpriseNumber, vatNumber: s.vatNumber }),
    fill(t.address, { postalAddress: s.postalAddress }),
    [s.websiteUrl, s.phone].filter(Boolean).join(' | '),
    '',
    f.contact
      ? fill(t.why, { email: f.contact.email, source: f.contact.sourceUrl || 'a public source', date: formatDate(f.language, f.contact.capturedOn) })
      : t.whyInbound,
    fill(t.privacy, { url: s.privacyNoticeUrl }),
    fill(t.unsubscribe, { url: f.unsubscribeUrl, domain: f.domain }),
  ];
  return lines.filter((l, i) => l !== '' || i === 4).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Final plain text = body core + standard signature separator + footer. */
export function composeText(bodyCore: string, footer: string): string {
  return `${bodyCore.trim()}\n\n${SIGNATURE_SEPARATOR}\n${footer.trim()}\n`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * Minimal HTML version of the same text: paragraphs, line breaks, and links ONLY for the URLs we put there
 * ourselves (report, unsubscribe, privacy notice, our website). No images, no styles that hide text, no tracking.
 */
export function textToHtml(text: string, linkable: string[]): string {
  const allowed = new Set(linkable.filter(Boolean));
  const paragraphs = text.trim().split(/\n{2,}/).map((p) => {
    const escaped = esc(p).replace(/https?:\/\/[^\s<>"']+/g, (raw) => {
      const url = raw.replace(/[.,;:!?)]+$/, '');
      const tail = raw.slice(url.length);
      const decoded = url.replace(/&amp;/g, '&');
      return allowed.has(decoded) ? `<a href="${url}">${url}</a>${tail}` : raw;
    });
    return `<p>${escaped.replace(/\n/g, '<br>\n')}</p>`;
  });
  return `<!doctype html>\n<html><head><meta charset="utf-8"></head><body style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5">\n${paragraphs.join('\n')}\n</body></html>\n`;
}

export interface HeaderInput { unsubscribeUrl: string; mailto: string | null }
/** RFC 8058 headers. The mailto URI is a fallback for clients that do not POST. */
export function listUnsubscribeHeaders(h: HeaderInput): OutboundEmail['headers'] {
  const parts = [`<${h.unsubscribeUrl}>`];
  if (h.mailto) parts.push(`<${h.mailto}>`);
  return { 'List-Unsubscribe': parts.join(', '), 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}

/** From, Reply-To and the unsubscribe mailbox must belong to the same organisation (no misleading Reply-To). */
export function senderProblems(sender: GrowthConfig['sender'], recipientDomain?: string | null): string[] {
  const issues: string[] = [];
  const from = sender.fromEmail.trim().toLowerCase();
  const reply = (sender.replyTo || sender.fromEmail).trim().toLowerCase();
  const fromDom = registrableDomain(from.slice(from.lastIndexOf('@') + 1));
  const replyDom = registrableDomain(reply.slice(reply.lastIndexOf('@') + 1));
  if (!from || !fromDom) issues.push('The sender address is missing.');
  if (fromDom && replyDom && fromDom !== replyDom) issues.push('Reply-To must use the same domain as the From address.');
  if (/@|<|>|"/.test(sender.fromName)) issues.push('The sender name may not contain an address or special characters.');
  if (!sender.fromName.trim()) issues.push('The sender name is missing.');
  if (recipientDomain && fromDom && registrableDomain(recipientDomain) === fromDom) issues.push('The sender may not use the recipient\'s own domain.');
  return issues;
}
