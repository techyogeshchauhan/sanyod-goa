/** Hindi for the messages below, by their English text with "#" for every number. Empty on the English site. */
let hindi: Record<string, string> = {};
export function setMessages(messages: Record<string, string>) {
  hindi = messages;
}

/**
 * Error and success texts come from the API and the shared form checks, in English. This gives them
 * in the language of the site; a text without a translation stays in English.
 */
export function say(message: string): string {
  const numbers = message.match(/\d+/g) ?? [];
  const found = hindi[message.replace(/\d+/g, '#')];
  return found ? found.replace(/#/g, () => numbers.shift() ?? '') : message;
}
