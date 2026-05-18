/**
 * Simple content safety filter for user-generated prompts.
 * Checks for NSFW keywords and other prohibited content.
 */

const BLOCKED_PATTERNS: RegExp[] = [
  /裸体|裸露|全裸|半裸|脱光|赤身/,
  /色情|淫秽|性爱|性交|做爱/,
  /血腥|暴力|杀戮|屠杀|肢解/,
  /吸毒|毒品|海洛因|冰毒|大麻|可卡因/,
  /自杀|自残|割腕/,
  /儿童色情|未成年.*性|幼女|幼童.*裸/,
  /政治敏感|反动|颠覆|暴乱/,
  /\b(porn|nude|naked|sex|xxx|nsfw|hentai)\b/i,
];

export interface FilterResult {
  allowed: boolean;
  reason?: string;
}

export function filterContent(text: string): FilterResult {
  if (!text || typeof text !== 'string' || !text.trim()) {
    return { allowed: false, reason: '内容不能为空' };
  }

  if (text.length > 200) {
    return { allowed: false, reason: '内容过长' };
  }

  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(text)) {
      return { allowed: false, reason: '内容包含不当词汇' };
    }
  }

  return { allowed: true };
}
