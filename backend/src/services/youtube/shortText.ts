const LIMIT = 360;

/** From here on the text asks for something that the site does not have. */
const REQUEST = /subscribe|सब्सक्राइब|comment|कमेंट|like करें|share करें/i;
const LINK = /https?:\/\/\S+|www\.\S+|#[\p{L}\p{M}\p{N}_]+/gu;
const EMOJI = /(?:\p{Extended_Pictographic}[\u{FE0F}\u{200D}\p{Emoji_Modifier}]*)+|[★☆]/gu;
/** The sign of a list point: a bullet, or a number. */
const POINT = /^(?:[•▪◦*-]|\d{1,2}[.)]?)\s+/;
const SENTENCE_END = /[।.?!:—-]["”’]?$/;

const stop = (text: string) => (!text || SENTENCE_END.test(text) ? text : `${text}${/[\u0900-\u097F]$/.test(text) ? '।' : '.'}`);

/**
 * A few sentences for the player, made from the description on YouTube: without links, hashtags, emojis, the title
 * line at the top and the requests to like and subscribe. A list becomes part of the sentence before it.
 */
export function shortText(description: string): string {
  const lines: string[] = [];
  for (const line of description.split('\n')) {
    if (REQUEST.test(line)) break;
    const clean = line.replace(LINK, '').replace(EMOJI, '').replace(/\s+/g, ' ').trim();
    if (/\p{L}/u.test(clean)) lines.push(clean);
  }
  if (lines.length > 1 && !SENTENCE_END.test(lines[0]!)) lines.shift();

  let text = '';
  let inList = false;
  for (const line of lines) {
    const isPoint = POINT.test(line);
    text = isPoint && inList ? `${text}, ` : `${stop(text)} `;
    text += line.replace(POINT, '').replace(/([:—])\s*•\s*/, '$1 ').replace(/\s*•\s*/g, ', ');
    inList = isPoint;
  }
  text = text.trim();
  if (text.length <= LIMIT) return inList ? stop(text) : text;

  const start = text.slice(0, LIMIT);
  const end = Math.max(...['।', '?', '!', '. '].map((mark) => start.lastIndexOf(mark)));
  return end > LIMIT / 4 ? start.slice(0, end + 1) : `${start.slice(0, start.lastIndexOf(' ')).replace(/[,;:—-]+$/, '')}…`;
}
