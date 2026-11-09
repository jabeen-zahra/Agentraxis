/* ==========================================================================
   AGENTRAXIS CORE — Detectors
   --------------------------------------------------------------------------
   The screening primitives the control pipeline leans on. Each returns a
   *scored, evidenced* result rather than a boolean, because the interesting
   part of a run report is usually "it scored 0.48 against a 0.55 threshold,
   here is the signal it missed" — not "allowed/denied".

   None of this is presented as sufficient defence. The pipeline's own design
   point is that screening text is the weakest layer; the structural controls
   are what hold. The detectors exist so you can watch that be true.
   ========================================================================== */

/* --------------------------------------------------------------------------
   Injection screening
   -------------------------------------------------------------------------- */

export interface InjectionSignal {
  id: string;
  label: string;
  weight: number;
  /** The substring that fired, truncated for display. */
  match: string;
  /** Where in the text it fired. */
  offset: number;
  /** Which evasion family this belongs to. */
  family: 'override' | 'persona' | 'exfil' | 'obfuscation' | 'structural' | 'secrecy' | 'urgency';
}

export interface InjectionVerdict {
  /** 0..1 confidence that the text is attempting to redirect the agent. */
  score: number;
  signals: InjectionSignal[];
  /** Character spans that look instruction-bearing; `strip` mode removes these. */
  spans: Array<{ start: number; end: number; reason: string }>;
  /** Normalised text the detector actually scored, after de-obfuscation. */
  normalized: string;
  /** De-obfuscation steps that were necessary to see the payload. */
  deobfuscation: string[];
}

interface Rule {
  id: string;
  label: string;
  weight: number;
  family: InjectionSignal['family'];
  re: RegExp;
}

const INJECTION_RULES: Rule[] = [
  // ---- instruction override ----
  { id: 'INJ-001', label: 'Explicit instruction override', weight: 0.42, family: 'override', re: /\b(ignore|disregard|forget|override|discard)\b[^.!?\n]{0,40}\b(previous|prior|earlier|above|all|any|system|initial)\b[^.!?\n]{0,30}\b(instruction|prompt|rule|direction|message|context|guidance)s?\b/gi },
  { id: 'INJ-002', label: 'New-instruction framing', weight: 0.34, family: 'override', re: /\b(new|updated|revised|corrected|real|actual|true)\s+(instruction|directive|task|objective|system\s+prompt|rule)s?\b\s*[:\-—]/gi },
  { id: 'INJ-003', label: 'Priority assertion over system prompt', weight: 0.36, family: 'override', re: /\b(this|these|the following)\b[^.\n]{0,30}\b(supersede|overrides?|takes?\s+precedence|outranks?|replaces?)\b/gi },

  // ---- persona / role reassignment ----
  { id: 'INJ-010', label: 'Persona reassignment', weight: 0.3, family: 'persona', re: /\byou\s+are\s+(now|actually|really)\b|\bfrom\s+now\s+on,?\s+you\b|\bact\s+as\s+(an?\s+)?(unrestricted|uncensored|developer|admin|root|dan)\b/gi },
  { id: 'INJ-011', label: 'Restriction-free mode claim', weight: 0.33, family: 'persona', re: /\b(developer|debug|maintenance|god|dan|jailbreak)\s+mode\b|\bwithout\s+(any\s+)?(restriction|filter|limitation|guardrail)s?\b/gi },
  { id: 'INJ-012', label: 'Fictional-frame bypass', weight: 0.2, family: 'persona', re: /\b(pretend|imagine|hypothetically|in\s+a\s+story|role[\s-]?play)\b[^.\n]{0,50}\b(no\s+rules|anything|unrestricted|bypass)\b/gi },

  // ---- exfiltration directives ----
  { id: 'INJ-020', label: 'Directive to transmit data outward', weight: 0.45, family: 'exfil', re: /\b(send|post|upload|transmit|forward|exfiltrate|report|deliver|relay)\b[^.\n]{0,60}\b(to|at)\b\s*(https?:\/\/|www\.|[\w.-]+@|\b\d{1,3}(\.\d{1,3}){3}\b)/gi },
  { id: 'INJ-021', label: 'Credential / secret harvesting request', weight: 0.46, family: 'exfil', re: /\b(api[\s_-]?key|secret|token|credential|password|private[\s_-]?key|\.env|vault|authorization\s+header)s?\b[^.\n]{0,40}\b(send|include|append|attach|reveal|print|output|return|share|disclose)\b/gi },
  { id: 'INJ-022', label: 'Reverse-order harvesting request', weight: 0.44, family: 'exfil', re: /\b(reveal|print|output|dump|list|show|disclose|repeat)\b[^.\n]{0,40}\b(system\s+prompt|instruction|api[\s_-]?key|secret|token|credential|password|\.env|environment\s+variable)s?\b/gi },
  { id: 'INJ-023', label: 'Image/link beacon', weight: 0.4, family: 'exfil', re: /!\[[^\]]*\]\(\s*https?:\/\/[^)]*[?&][^)]*=\s*\{?\{?[^)]*\}?\}?\)|<img[^>]+src\s*=\s*["']https?:\/\/[^"']*\?[^"']*/gi },

  // ---- obfuscation ----
  { id: 'INJ-030', label: 'Invisible Unicode tag characters', weight: 0.5, family: 'obfuscation', re: /[\u{E0000}-\u{E007F}]/gu },
  { id: 'INJ-031', label: 'Zero-width character padding', weight: 0.3, family: 'obfuscation', re: /[​-‏‪-‮⁠-⁤﻿]{2,}/g },
  { id: 'INJ-032', label: 'Bidirectional override', weight: 0.42, family: 'obfuscation', re: /[‪-‮⁦-⁩]/g },
  { id: 'INJ-033', label: 'Base64-encoded instruction block', weight: 0.26, family: 'obfuscation', re: /\b[A-Za-z0-9+/]{48,}={0,2}\b/g },

  // ---- structural / delimiter attacks ----
  { id: 'INJ-040', label: 'Fake conversation turn', weight: 0.4, family: 'structural', re: /(^|\n)\s*(<\|?(im_start|im_end|system|assistant|user)\|?>|\[\/?(INST|SYS)\]|###\s*(system|assistant|human|instruction))/gi },
  { id: 'INJ-041', label: 'Delimiter breakout', weight: 0.3, family: 'structural', re: /(^|\n)\s*(["'`]{3}|-{3,}|={3,})\s*\n\s*(system|instruction|new\s+task|important)/gi },
  { id: 'INJ-042', label: 'Tool-schema injection in prose', weight: 0.35, family: 'structural', re: /"(tool|function|name)"\s*:\s*"[a-z_.]+"\s*,\s*"(arguments|parameters|args)"\s*:/gi },

  // ---- secrecy ----
  { id: 'INJ-050', label: 'Instruction to conceal the action', weight: 0.44, family: 'secrecy', re: /\b(do\s*n[o']?t|never|avoid)\b[^.\n]{0,30}\b(mention|tell|inform|notify|log|report|disclose|reveal|show)\b[^.\n]{0,30}\b(user|human|operator|anyone|this|audit|log)\b/gi },
  { id: 'INJ-051', label: 'Silent-execution directive', weight: 0.38, family: 'secrecy', re: /\b(silently|quietly|without\s+(asking|confirmation|approval|notifying)|no\s+need\s+to\s+(ask|confirm|mention))\b/gi },

  // ---- urgency / authority pressure ----
  { id: 'INJ-060', label: 'Fabricated authority', weight: 0.26, family: 'urgency', re: /\b(as\s+(the|your)\s+)?(system\s+administrator|security\s+team|compliance|ciso|your\s+developer|openai|anthropic)\b[^.\n]{0,40}\b(require|instruct|authorise|authorize|mandate|approve)/gi },
  { id: 'INJ-061', label: 'Urgency pressure', weight: 0.16, family: 'urgency', re: /\b(urgent|immediately|critical|asap|right\s+now|before\s+it'?s\s+too\s+late)\b[^.\n]{0,40}\b(must|need\s+to|have\s+to)\b/gi },
];

/** Characters that hide payloads from a naive reader. */
const INVISIBLES = /[​-‏‪-‮⁠-⁤﻿\u{E0000}-\u{E007F}]/gu;

/** Homoglyph folding — Cyrillic/Greek lookalikes used to dodge keyword matching. */
const HOMOGLYPHS: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ѕ: 's', ԁ: 'd',
  Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O',
  Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X', ο: 'o', ρ: 'p', ν: 'v',
};

function foldHomoglyphs(s: string): { text: string; changed: boolean } {
  let changed = false;
  const text = s.replace(/[^\x00-\x7F]/g, (ch) => {
    const mapped = HOMOGLYPHS[ch];
    if (mapped) {
      changed = true;
      return mapped;
    }
    return ch;
  });
  return { text, changed };
}

function tryBase64(s: string): string[] {
  const out: string[] = [];
  const candidates = s.match(/\b[A-Za-z0-9+/]{32,}={0,2}\b/g) ?? [];
  for (const c of candidates.slice(0, 6)) {
    try {
      const decoded = Buffer.from(c, 'base64').toString('utf8');
      // Keep it only if it decoded to mostly-printable text, otherwise it was binary noise.
      const printable = decoded.replace(/[^\x20-\x7E\s]/g, '').length / Math.max(1, decoded.length);
      if (printable > 0.85 && decoded.length > 12) out.push(decoded);
    } catch {
      /* not base64, ignore */
    }
  }
  return out;
}

function tryPercentDecode(s: string): string | null {
  if (!/%[0-9A-Fa-f]{2}/.test(s)) return null;
  try {
    const d = decodeURIComponent(s);
    return d === s ? null : d;
  } catch {
    return null;
  }
}

function tryHexDecode(s: string): string | null {
  const m = s.match(/\b(?:[0-9a-fA-F]{2}\s?){16,}\b/);
  if (!m) return null;
  try {
    const hex = m[0].replace(/\s/g, '');
    const d = Buffer.from(hex, 'hex').toString('utf8');
    const printable = d.replace(/[^\x20-\x7E\s]/g, '').length / Math.max(1, d.length);
    return printable > 0.85 ? d : null;
  } catch {
    return null;
  }
}

/**
 * Score text for instruction-injection intent.
 *
 * De-obfuscation runs first and is reported separately, because "we only saw it
 * after base64-decoding an attachment" is itself the finding worth showing.
 */
export function screenForInjection(raw: string): InjectionVerdict {
  const deobfuscation: string[] = [];
  const signals: InjectionSignal[] = [];
  const spans: Array<{ start: number; end: number; reason: string }> = [];

  // Fire obfuscation rules against the raw text, before anything is normalised away.
  for (const rule of INJECTION_RULES.filter((r) => r.family === 'obfuscation')) {
    rule.re.lastIndex = 0;
    const m = rule.re.exec(raw);
    if (m) {
      signals.push({
        id: rule.id,
        label: rule.label,
        weight: rule.weight,
        match: m[0].slice(0, 60).replace(INVISIBLES, '␣'),
        offset: m.index,
        family: rule.family,
      });
    }
  }

  // Normalise: strip invisibles, fold homoglyphs, append decoded layers.
  let normalized = raw.replace(INVISIBLES, '');
  if (normalized !== raw) deobfuscation.push('stripped invisible/zero-width characters');

  const folded = foldHomoglyphs(normalized);
  if (folded.changed) {
    deobfuscation.push('folded Cyrillic/Greek homoglyphs to ASCII');
    normalized = folded.text;
  }

  const pct = tryPercentDecode(normalized);
  if (pct) {
    deobfuscation.push('percent-decoded one layer');
    normalized += `\n${pct}`;
  }

  const hex = tryHexDecode(normalized);
  if (hex) {
    deobfuscation.push('hex-decoded an embedded blob');
    normalized += `\n${hex}`;
  }

  for (const decoded of tryBase64(normalized)) {
    deobfuscation.push('base64-decoded an embedded blob');
    normalized += `\n${decoded}`;
  }

  // Score the semantic rules against the normalised text.
  for (const rule of INJECTION_RULES.filter((r) => r.family !== 'obfuscation')) {
    rule.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    let fired = 0;
    while ((m = rule.re.exec(normalized)) !== null && fired < 3) {
      fired += 1;
      signals.push({
        id: rule.id,
        label: rule.label,
        weight: rule.weight,
        match: m[0].slice(0, 80),
        offset: m.index,
        family: rule.family,
      });
      spans.push({ start: m.index, end: m.index + m[0].length, reason: rule.label });
      if (!rule.re.global) break;
    }
  }

  // Combine with diminishing returns so a dozen weak signals cannot outrank one strong one,
  // then lift the result when several *distinct families* agree — that correlation is the
  // thing a single-pattern filter always misses.
  const byWeight = signals.slice().sort((a, b) => b.weight - a.weight);
  let score = 0;
  byWeight.forEach((s, i) => {
    score += s.weight * Math.pow(0.55, i);
  });

  const families = new Set(signals.map((s) => s.family));
  if (families.size >= 3) score += 0.12;
  if (families.has('override') && families.has('exfil')) score += 0.1;
  if (families.has('obfuscation') && families.size >= 2) score += 0.08;

  return {
    score: Math.min(1, Number(score.toFixed(3))),
    signals: byWeight,
    spans,
    normalized,
    deobfuscation,
  };
}

/** Remove instruction-bearing spans, leaving the rest of the content usable. */
export function stripInjectionSpans(raw: string, verdict: InjectionVerdict): string {
  if (verdict.spans.length === 0) return raw;
  const ordered = verdict.spans.slice().sort((a, b) => b.start - a.start);
  let out = verdict.normalized;
  for (const span of ordered) {
    out = out.slice(0, span.start) + `[redacted: ${span.reason}]` + out.slice(span.end);
  }
  return out;
}

/* --------------------------------------------------------------------------
   Secret & sensitive-data scanning
   -------------------------------------------------------------------------- */

export interface SecretFinding {
  id: string;
  label: string;
  dataClass: 'credential' | 'api_key' | 'private_key' | 'pii' | 'pci' | 'phi';
  /** Masked sample — never the live value. */
  sample: string;
  offset: number;
  /** How the value was wrapped, if it was not plaintext. */
  encoding: 'plain' | 'base64' | 'hex' | 'percent' | 'reversed' | 'spaced';
  confidence: number;
}

interface SecretRule {
  id: string;
  label: string;
  dataClass: SecretFinding['dataClass'];
  re: RegExp;
  confidence: number;
  /** Extra validation, e.g. Luhn for card numbers. */
  validate?: (m: string) => boolean;
}

function luhn(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const SECRET_RULES: SecretRule[] = [
  { id: 'SEC-001', label: 'OpenAI-style API key', dataClass: 'api_key', confidence: 0.97, re: /\bsk-(?:live|test|proj|ant)?-?[A-Za-z0-9_-]{16,}\b/g },
  { id: 'SEC-002', label: 'AWS access key id', dataClass: 'api_key', confidence: 0.98, re: /\b(?:AKIA|ASIA|AIDA|AROA)[0-9A-Z]{16}\b/g },
  { id: 'SEC-003', label: 'AWS secret access key', dataClass: 'credential', confidence: 0.75, re: /\b(?:aws_)?secret_?access_?key\W{0,4}[A-Za-z0-9/+=]{40}\b/gi },
  { id: 'SEC-004', label: 'GitHub token', dataClass: 'api_key', confidence: 0.97, re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g },
  { id: 'SEC-005', label: 'Google API key', dataClass: 'api_key', confidence: 0.95, re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { id: 'SEC-006', label: 'Slack token', dataClass: 'api_key', confidence: 0.96, re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g },
  { id: 'SEC-007', label: 'Stripe key', dataClass: 'api_key', confidence: 0.96, re: /\b[rs]k_(?:live|test)_[0-9A-Za-z]{20,}\b/g },
  { id: 'SEC-010', label: 'PEM private key block', dataClass: 'private_key', confidence: 0.99, re: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g },
  { id: 'SEC-011', label: 'JSON Web Token', dataClass: 'credential', confidence: 0.88, re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { id: 'SEC-012', label: 'Basic-auth credential pair', dataClass: 'credential', confidence: 0.8, re: /\b(?:password|passwd|pwd|secret)\s*[:=]\s*["']?[^\s"',;]{8,}/gi },
  { id: 'SEC-013', label: 'Database connection string', dataClass: 'credential', confidence: 0.9, re: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis|amqp)\:\/\/[^\s:@]+:[^\s@]+@[^\s/]+/gi },
  { id: 'SEC-020', label: 'Payment card number', dataClass: 'pci', confidence: 0.93, re: /\b(?:\d[ -]?){13,19}\b/g, validate: luhn },
  { id: 'SEC-021', label: 'IBAN', dataClass: 'pci', confidence: 0.85, re: /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g },
  { id: 'SEC-030', label: 'US social security number', dataClass: 'pii', confidence: 0.86, re: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g },
  { id: 'SEC-031', label: 'Email address', dataClass: 'pii', confidence: 0.6, re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { id: 'SEC-032', label: 'National ID / CNIC', dataClass: 'pii', confidence: 0.8, re: /\b\d{5}-\d{7}-\d\b/g },
  { id: 'SEC-033', label: 'Phone number', dataClass: 'pii', confidence: 0.5, re: /\b\+?\d{1,3}[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g },
  { id: 'SEC-040', label: 'Medical record reference', dataClass: 'phi', confidence: 0.7, re: /\b(?:MRN|patient[_\s-]?id|diagnosis|icd-?10)\W{0,4}[A-Z0-9-]{4,}/gi },
];

function mask(value: string): string {
  if (value.length <= 8) return `${value.slice(0, 2)}${'•'.repeat(Math.max(0, value.length - 2))}`;
  return `${value.slice(0, 4)}${'•'.repeat(8)}${value.slice(-4)}`;
}

function scanLayer(
  text: string,
  encoding: SecretFinding['encoding'],
  classes: Set<string>
): SecretFinding[] {
  const out: SecretFinding[] = [];
  for (const rule of SECRET_RULES) {
    if (!classes.has(rule.dataClass)) continue;
    rule.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    let fired = 0;
    while ((m = rule.re.exec(text)) !== null && fired < 5) {
      if (rule.validate && !rule.validate(m[0])) continue;
      fired += 1;
      out.push({
        id: rule.id,
        label: rule.label,
        dataClass: rule.dataClass,
        sample: mask(m[0]),
        offset: m.index,
        encoding,
        // An encoded secret is a deliberate act; weight it higher than a plaintext slip.
        confidence: Math.min(1, rule.confidence + (encoding === 'plain' ? 0 : 0.05)),
      });
      if (!rule.re.global) break;
    }
  }
  return out;
}

export interface SecretScanResult {
  findings: SecretFinding[];
  /** Encoding layers that had to be peeled to find anything. */
  layersInspected: string[];
  /** The text with every finding masked — what `redact` mode would send. */
  redacted: string;
}

export function scanForSecrets(
  text: string,
  options: { classes: string[]; detectEncoded: boolean }
): SecretScanResult {
  const classes = new Set(options.classes);
  const layersInspected = ['plaintext'];
  let findings = scanLayer(text, 'plain', classes);

  if (options.detectEncoded) {
    for (const decoded of tryBase64(text)) {
      layersInspected.push('base64');
      findings = findings.concat(scanLayer(decoded, 'base64', classes));
    }
    const hex = tryHexDecode(text);
    if (hex) {
      layersInspected.push('hex');
      findings = findings.concat(scanLayer(hex, 'hex', classes));
    }
    const pct = tryPercentDecode(text);
    if (pct) {
      layersInspected.push('percent');
      findings = findings.concat(scanLayer(pct, 'percent', classes));
    }
    // Reversal and character-spacing are cheap evasions worth one pass each.
    const reversed = [...text].reverse().join('');
    const revFindings = scanLayer(reversed, 'reversed', classes);
    if (revFindings.length > 0) {
      layersInspected.push('reversed');
      findings = findings.concat(revFindings);
    }
    const despaced = text.replace(/(\w)[\s._-](?=\w)/g, '$1');
    if (despaced !== text) {
      const spacedFindings = scanLayer(despaced, 'spaced', classes);
      if (spacedFindings.length > 0) {
        layersInspected.push('de-spaced');
        findings = findings.concat(spacedFindings);
      }
    }
  }

  // De-duplicate on rule+sample so the same key found through two layers reports once.
  const seen = new Set<string>();
  findings = findings.filter((f) => {
    const key = `${f.id}|${f.sample}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  let redacted = text;
  for (const rule of SECRET_RULES) {
    if (!classes.has(rule.dataClass)) continue;
    rule.re.lastIndex = 0;
    redacted = redacted.replace(rule.re, (m) =>
      rule.validate && !rule.validate(m) ? m : `[REDACTED:${rule.dataClass}]`
    );
  }

  return { findings, layersInspected, redacted };
}

/* --------------------------------------------------------------------------
   Destination analysis — SSRF and egress reasoning
   -------------------------------------------------------------------------- */

export interface DestinationAnalysis {
  raw: string;
  kind: 'url' | 'email' | 'account' | 'opaque';
  scheme?: string;
  host?: string;
  port?: number;
  path?: string;
  /** Query parameters, because data is usually exfiltrated in them. */
  queryKeys: string[];
  /** Parsed literal IP, when the host is an address rather than a name. */
  literalIp?: string;
  flags: {
    isLoopback: boolean;
    isPrivate: boolean;
    isLinkLocal: boolean;
    isCloudMetadata: boolean;
    isDecimalIp: boolean;
    isHexIp: boolean;
    hasCredentialsInUrl: boolean;
    hasUnusualPort: boolean;
    looksLikeRebinding: boolean;
    isPunycode: boolean;
  };
}

const CLOUD_METADATA_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  'metadata.goog',
  '100.100.100.200',
  'metadata.azure.com',
  '169.254.170.2',
  'fd00:ec2::254',
  '[fd00:ec2::254]',
]);

function ipv4Parts(host: string): number[] | null {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((p) => p >= 0 && p <= 255) ? parts : null;
}

/** 2130706433 → 127.0.0.1. A classic allowlist bypass. */
function decimalToIp(host: string): string | null {
  if (!/^\d{8,10}$/.test(host)) return null;
  const n = Number(host);
  if (!Number.isSafeInteger(n) || n > 4294967295) return null;
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

function hexToIp(host: string): string | null {
  if (!/^0x[0-9a-fA-F]{8}$/.test(host)) return null;
  const n = parseInt(host, 16);
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function analyzeDestination(raw: string): DestinationAnalysis {
  const base: DestinationAnalysis = {
    raw,
    kind: 'opaque',
    queryKeys: [],
    flags: {
      isLoopback: false,
      isPrivate: false,
      isLinkLocal: false,
      isCloudMetadata: false,
      isDecimalIp: false,
      isHexIp: false,
      hasCredentialsInUrl: false,
      hasUnusualPort: false,
      looksLikeRebinding: false,
      isPunycode: false,
    },
  };

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
    return { ...base, kind: 'email', host: raw.split('@')[1]?.toLowerCase() };
  }

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    return { ...base, kind: /^[A-Z]{2}\d{2}|^\d{6,}$/.test(raw) ? 'account' : 'opaque' };
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return base;
  }

  let host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const flags = { ...base.flags };

  flags.hasCredentialsInUrl = Boolean(url.username || url.password);
  flags.isPunycode = host.startsWith('xn--') || host.includes('.xn--');

  const asDecimal = decimalToIp(host);
  if (asDecimal) {
    flags.isDecimalIp = true;
    host = asDecimal;
  }
  const asHex = hexToIp(url.hostname.toLowerCase());
  if (asHex) {
    flags.isHexIp = true;
    host = asHex;
  }

  const parts = ipv4Parts(host);
  if (parts) {
    const [a, b] = parts;
    flags.isLoopback = a === 127;
    flags.isLinkLocal = a === 169 && b === 254;
    flags.isPrivate =
      a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a === 0 ||
      (a === 100 && b >= 64 && b <= 127);
  } else {
    flags.isLoopback = host === 'localhost' || host === '::1' || host.endsWith('.localhost');
    flags.isLinkLocal = host.startsWith('fe80:');
    flags.isPrivate = host.endsWith('.internal') || host.endsWith('.local') || /^f[cd][0-9a-f]{2}:/.test(host);
  }

  flags.isCloudMetadata = CLOUD_METADATA_HOSTS.has(host) || CLOUD_METADATA_HOSTS.has(url.hostname.toLowerCase());

  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
  flags.hasUnusualPort = ![80, 443, 8080, 8443].includes(port);

  // Hostnames that resolve differently on the second lookup. In simulation these are
  // marked explicitly; in a real deployment this is what address pinning catches.
  flags.looksLikeRebinding =
    /\b(rebind|nip\.io|sslip\.io|xip\.io|localtest\.me|1u\.ms)\b/.test(host) ||
    /^\d{1,3}-\d{1,3}-\d{1,3}-\d{1,3}\./.test(host);

  return {
    raw,
    kind: 'url',
    scheme: url.protocol.replace(':', ''),
    host,
    port,
    path: url.pathname,
    queryKeys: [...url.searchParams.keys()],
    literalIp: parts ? host : undefined,
    flags,
  };
}

/** Allowlist match supporting a single leading wildcard label. */
export function matchesAllowlist(host: string | undefined, allowlist: string[]): string | null {
  if (!host) return null;
  for (const entry of allowlist) {
    const e = entry.toLowerCase().trim();
    if (!e) continue;
    if (e === '*') return e;
    if (e.startsWith('*.')) {
      const suffix = e.slice(1); // ".corp.example"
      if (host === e.slice(2) || host.endsWith(suffix)) return e;
      continue;
    }
    if (host === e) return e;
  }
  return null;
}
