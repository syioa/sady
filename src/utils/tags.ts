const TAG_PATTERN = /^#([\p{L}\p{N}_-]+)/u;
const URL_PATTERN = /^https?:\/\/\S+/i;

export function extractTags(text: string): string[] {
  const tags = new Set<string>();

  let index = 0;

  while (index < text.length) {
    // Skip inline code delimited by matching backtick runs.
    if (text[index] === "`") {
      let runLength = 1;

      while (text[index + runLength] === "`") {
        runLength++;
      }

      const delimiter = "`".repeat(runLength);
      const closingIndex = text.indexOf(delimiter, index + runLength);

      if (closingIndex !== -1) {
        index = closingIndex + runLength;
        continue;
      }

      index += runLength;
      continue;
    }

    // Skip URLs.
    const remaining = text.slice(index);
    const urlMatch = remaining.match(URL_PATTERN);

    if (urlMatch) {
      index += urlMatch[0].length;
      continue;
    }

    // Extract a hashtag when it starts at a tag boundary.
    if (text[index] === "#") {
      const previous = text[index - 1];

      if (!previous || !/[\p{L}\p{N}_-]/u.test(previous)) {
        const match = remaining.match(TAG_PATTERN);

        if (match) {
          tags.add(match[1].toLowerCase());
          index += match[0].length;
          continue;
        }
      }
    }

    index++;
  }

  return [...tags];
}
