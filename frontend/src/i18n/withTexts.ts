/** Adds the texts of a list in the language files to its icons, colours and links, which stay in the code. */
export const withTexts = <A extends object, B extends object>(items: A[], texts: B[]): (A & B)[] => items.map((item, i) => ({ ...item, ...(texts[i] as B) }));
