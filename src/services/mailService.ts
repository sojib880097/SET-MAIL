import type { EmailMessage, TempAccount } from '../types';

const MAIL_TM_BASE = 'https://api.mail.tm';
const FALLBACK_DOMAINS = ['setmail.io', 'flashbox.me', 'swiftmail.org', 'otpmail.net'];
const usedAddresses = new Set<string>();
let cachedDomains: string[] = [];

export function generateFreshUsername(): string {
  const prefixes = ['set', 'mail', 'fast', 'pro', 'vip', 'sky', 'zen', 'nova'];
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const timePart = Date.now().toString(36).slice(-4);
  let randPart = '';
  for (let i = 0; i < 5; i++) {
    randPart += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}.${timePart}${randPart}`;
}

export function createInstantFallbackAccount(): TempAccount {
  const domainPool = cachedDomains.length > 0 ? cachedDomains : FALLBACK_DOMAINS;
  const pickedDomain = domainPool[Math.floor(Math.random() * domainPool.length)];
  let freshAddress = '';
  do {
    freshAddress = `${generateFreshUsername()}@${pickedDomain}`;
  } while (usedAddresses.has(freshAddress));
  usedAddresses.add(freshAddress);

  return {
    email: freshAddress,
    password: `SetMail#${Math.floor(100000 + Math.random() * 900000)}`,
    token: '',
    accountId: '',
    isLiveApi: false,
  };
}

export async function createLiveMailTmAccount(): Promise<TempAccount> {
  if (cachedDomains.length === 0) {
    const domainRes = await fetch(`${MAIL_TM_BASE}/domains`);
    if (!domainRes.ok) throw new Error('Domain fetch failed');
    const domainData = await domainRes.json();
    const domains = (domainData['hydra:member'] || []) as Array<{ domain: string }>;
    if (domains.length === 0) throw new Error('No domains available');
    cachedDomains = domains.map((d) => d.domain);
  }

  const pickedDomain = cachedDomains[Math.floor(Math.random() * cachedDomains.length)];
  let freshAddress = '';
  do {
    freshAddress = `${generateFreshUsername()}@${pickedDomain}`;
  } while (usedAddresses.has(freshAddress));
  usedAddresses.add(freshAddress);

  const password = `SetMail#${Math.floor(100000 + Math.random() * 900000)}`;

  const accRes = await fetch(`${MAIL_TM_BASE}/accounts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address: freshAddress, password }),
  });
  if (!accRes.ok) throw new Error('Account creation failed');
  const accData = await accRes.json();

  const tokenRes = await fetch(`${MAIL_TM_BASE}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address: freshAddress, password }),
  });
  if (!tokenRes.ok) throw new Error('Token fetch failed');
  const tokenData = await tokenRes.json();

  return {
    email: freshAddress,
    password,
    token: tokenData.token,
    accountId: accData.id,
    isLiveApi: true,
  };
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractOtpCode(text: string): string {
  if (!text) return '';
  const clean = stripHtmlTags(text);

  // 1. Prefer numeric codes right next to OTP/verification keywords (e.g. "FB-12345", "123-456", "code: 849201")
  const keywordMatch = clean.match(
    /(?:code|otp|pin|passcode|verify|verification|confirm|security)[^\d]{0,24}(\d{3}[-\s]?\d{3}|\d{4,8})/i,
  );
  if (keywordMatch) {
    return keywordMatch[1].replace(/[-\s]/g, '');
  }

  // 2. Hyphenated 6-digit codes like 482-910
  const hyphenMatch = clean.match(/\b(\d{3}-\d{3})\b/);
  if (hyphenMatch) {
    return hyphenMatch[1].replace('-', '');
  }

  // 3. Any standalone 4-8 digit number, preferring non-year numbers
  const allDigits = [...clean.matchAll(/\b(\d{4,8})\b/g)].map((m) => m[1]);
  if (allDigits.length === 0) return '';
  const nonYear = allDigits.find((d) => !/^20[2-3]\d$/.test(d));
  return nonYear || allDigits[0];
}

interface MailTmSummary {
  id: string;
  from?: { address?: string };
  subject?: string;
  intro?: string;
}

export async function fetchNewInboxMessages(
  token: string,
  seenIds: Set<string>,
): Promise<EmailMessage[]> {
  if (!token) return [];

  const res = await fetch(`${MAIL_TM_BASE}/messages`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const data = await res.json();
  const items = (data['hydra:member'] || []) as MailTmSummary[];

  const newMessages: EmailMessage[] = [];
  for (const msg of items) {
    if (!seenIds.has(msg.id)) {
      seenIds.add(msg.id);
      let bodyText = msg.intro || '';
      try {
        const fullRes = await fetch(`${MAIL_TM_BASE}/messages/${msg.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (fullRes.ok) {
          const fullData = await fullRes.json();
          if (fullData?.text && String(fullData.text).trim().length > 0) {
            bodyText = String(fullData.text);
          } else if (Array.isArray(fullData?.html) && fullData.html.length > 0) {
            bodyText = stripHtmlTags(fullData.html.join(' '));
          } else if (typeof fullData?.html === 'string' && fullData.html.trim().length > 0) {
            bodyText = stripHtmlTags(fullData.html);
          }
        }
      } catch {
        // Keep intro fallback
      }

      const subject = msg.subject || '(No Subject)';
      const otp = extractOtpCode(`${subject} ${bodyText}`);

      newMessages.push({
        id: msg.id,
        from: msg.from?.address || 'Unknown Sender',
        subject,
        intro: msg.intro || bodyText.slice(0, 90),
        text: bodyText,
        otp,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    }
  }

  return newMessages;
}

export function buildSimulatedOtpEmail(): EmailMessage {
  const randomOtp = Math.floor(100000 + Math.random() * 900000).toString();
  return {
    id: `sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    from: 'security@verify-service.com',
    subject: `${randomOtp} is your verification code`,
    intro: `Your SET MAIL verification code is ${randomOtp}. Valid for 10 minutes.`,
    text: `Hello,\n\nYour verification code is: ${randomOtp}\n\nPlease enter this code to complete your verification. Do not share this code with anyone.`,
    otp: randomOtp,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}
