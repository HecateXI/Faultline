/**
 * Error-looking text that a visitor can see. Pure: takes innerText lines. The collector then locates the
 * matching element in the DOM and drops hits inside <pre>/<code> (documentation, not a malfunction).
 */
const LINE_PATTERNS: Array<{ id: string; re: RegExp }> = [
  { id: 'php_error', re: /\b(Fatal error|Parse error|Warning|Notice|Deprecated|Strict Standards)\b\s*:\s.{0,300}?\bon line\b\s*\d*/i },
  { id: 'php_fatal', re: /\bFatal error\b\s*:/i },
  { id: 'uncaught', re: /\bUncaught\s+(?:\w*Error|\w*Exception|\(in promise\)|exception)\b/ },
  { id: 'js_error', re: /\b(?:TypeError|ReferenceError|SyntaxError|RangeError)\s*:\s+\S/ },
  { id: 'sql', re: /SQLSTATE\[|\bYou have an error in your SQL syntax\b|\bmysqli?_\w+\(\)|\bORA-\d{5}\b|\bpg_query\(\)/i },
  { id: 'database', re: /\b(?:database error|error establishing a database connection|database connection (?:failed|error)|could not connect to (?:the )?database|databasefout|erreur de base de donn[ée]es|datenbankfehler)\b/i },
  { id: 'http_500', re: /^(?:5\d\d\s*[-–:]?\s*)?(?:Internal Server Error|Bad Gateway|Service (?:Temporarily )?Unavailable|Gateway Time-?out)\.?$/i },
  { id: 'http_500_inline', re: /\b50[0234]\s+(?:Internal Server Error|Bad Gateway|Service (?:Temporarily )?Unavailable|Gateway Time-?out)\b/i },
  { id: 'http_404', re: /^(?:(?:Error\s*)?404\s*[-–:|]?\s*(?:Not Found|Page Not Found|File Not Found)?|Not Found|Page not found|404 Not Found|Pagina niet gevonden|Page non trouv[ée]e|Page introuvable|Seite nicht gefunden)\.?!?$/i },
  { id: 'http_404_server', re: /\bThe requested URL .{0,120}was not found on this server\b/i },
  { id: 'whoops', re: /\bWhoops!?,? (?:looks like )?something went wrong\b|^Whoops!?$|\bSomething went wrong\b.{0,40}\b(?:try again|error)\b|\bApplication error\b|\bAn unexpected error (?:has )?occurred\b|\bEr is (?:een fout|iets mis)gegaan\b|\bUne erreur (?:est survenue|s'est produite)\b|\bEin Fehler ist aufgetreten\b/i },
  { id: 'stack_trace', re: /^\s*at\s+[\w$.<>\[\] ]+\s*\(.{1,200}:\d+:\d+\)\s*$|^\s*at\s+(?:https?|file|webpack):\/\/\S+:\d+:\d+\s*$|\bTraceback \(most recent call last\)|\bStack trace:\s*$|^#\d+\s+\/[\w/.-]+\.php\(\d+\)|\bException in thread\b|^\s*File ".+", line \d+, in /i },
  { id: 'asp_error', re: /\bServer Error in '.*' Application\b|\bRuntime Error\b.{0,40}\bApplication\b/i },
  { id: 'template_tag', re: /\{\{\s*[\w$.|:'"()\[\] -]{1,60}\s*\}\}|\{%\s*[\w$.|:'"()= -]{1,60}\s*%\}|<%=?\s*[\w$.()\[\] -]{1,60}\s*%>|\$\{[\w$.()\[\]]{1,40}\}/ },
  { id: 'js_value', re: /^(?:undefined|NaN|\[object Object\]|null)$/ },
  { id: 'js_value_inline', re: /\[object Object\]|(?:[:=€$£]\s?)(?:undefined|NaN)\b|\b(?:undefined|NaN)\s?(?:€|EUR|%|px)|\bundefined undefined\b|\bNaN\s*[/:]\s*NaN\b|^(?:[\w ]{1,30}[:=]\s*)(?:undefined|null|NaN)$/ },
];

export interface ErrorTextHit { text: string; pattern: string }

export function findErrorTexts(lines: string[], max = 12): ErrorTextHit[] {
  const out: ErrorTextHit[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    if (line.length > 2000) continue;
    for (const { id, re } of LINE_PATTERNS) {
      const m = re.exec(line);
      if (!m) continue;
      // Keep the visible line (trimmed) rather than only the match: it is the evidence quote.
      const text = line.length <= 240 ? line : line.slice(Math.max(0, m.index - 40), m.index + 200);
      if (!seen.has(text)) { seen.add(text); out.push({ text, pattern: id }); }
      break;
    }
    if (out.length >= max) break;
  }
  return out;
}

/** Bot-protection / challenge interstitials: scanning these would report nonsense about the real site. */
export function detectBotProtection(input: { status: number | null; title: string; text: string; headers?: Record<string, string>; html?: string }): string | null {
  const title = input.title.trim(); const text = input.text.slice(0, 3000); const h = input.headers ?? {};
  if (h['cf-mitigated'] === 'challenge') return 'Cloudflare challenge page';
  if (/^(just a moment\.{0,3}|attention required!?( \| cloudflare)?|access denied|please wait\.{0,3}|verifying\.{0,3}|ddos-guard|security check|bot verification|are you a robot\??|un instant\.{0,3}|einen moment\.{0,3}|even geduld\.{0,3})$/i.test(title)) {
    if (/cloudflare|checking (?:if the site connection is secure|your browser)|verify(?:ing)? (?:that )?you are (?:a )?human|ray id|enable javascript and cookies|ddos|captcha|security service|reference #|akamai|incapsula|sucuri|perimeterx|datadome/i.test(text) || (input.status !== null && [403, 429, 503].includes(input.status)) || text.length < 400) return `Challenge page ("${title}")`;
  }
  const shortPage = text.length < 1200;
  if (shortPage && /verify(?:ing)? (?:that )?you(?: are|'re) (?:a )?human|checking your browser before accessing|please complete the security check|press (?:and|&) hold|complete the captcha|i'?m not a robot|unusual traffic from your (?:computer )?network|request unsuccessful\. incapsula|pardon our interruption|bevestig dat je geen robot bent|v[ée]rifi(?:ez|cation) que vous (?:n')?[êe]tes (?:pas un robot|humain)|sind sie ein mensch/i.test(text)) return 'Human-verification (captcha) page';
  if (shortPage && input.html && /(challenges\.cloudflare\.com|\/cdn-cgi\/challenge-platform\/|hcaptcha\.com\/1\/api\.js|geo\.captcha-delivery\.com|_Incapsula_Resource|px-captcha)/i.test(input.html) && text.length < 500) return 'Bot-protection challenge';
  return null;
}
