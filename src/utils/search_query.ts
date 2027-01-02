export type SearchExpression =
  | { type: "text"; value: string }
  | { type: "tags"; values: string[] }
  | {
      type: "filter";
      operator: "created" | "after" | "before";
      value: string;
    }
  | { type: "and"; left: SearchExpression; right: SearchExpression }
  | { type: "or"; left: SearchExpression; right: SearchExpression };

type Token =
  | { type: "text"; value: string }
  | { type: "tags"; values: string[] }
  | {
      type: "filter";
      operator: "created" | "after" | "before";
      value: string;
    }
  | { type: "and" | "or" | "left" | "right" };

export type SearchTokenKind =
  | "text"
  | "tag"
  | "operator"
  | "filter-name"
  | "filter-value"
  | "parenthesis";

export interface SearchTokenRange {
  type: SearchTokenKind;
  from: number;
  to: number;
}

export function getSearchTokenRanges(query: string): SearchTokenRange[] {
  const pattern =
    /\s+|AND\b|OR\b|\(|\)|#[\p{L}\p{N}_-]+|(?:created|after|before):[^\s()]+|[^\s()]+/giu;

  const ranges: SearchTokenRange[] = [];

  for (const match of query.matchAll(pattern)) {
    const value = match[0];
    const from = match.index;

    if (/^\s+$/u.test(value)) continue;

    if (/^(AND|OR)$/iu.test(value)) {
      ranges.push({ type: "operator", from, to: from + value.length });
      continue;
    }

    if (value === "(" || value === ")") {
      ranges.push({ type: "parenthesis", from, to: from + 1 });
      continue;
    }

    if (value.startsWith("#")) {
      ranges.push({ type: "tag", from, to: from + value.length });
      continue;
    }

    const filter = /^(created|after|before):(.+)$/iu.exec(value);

    if (filter) {
      const nameLength = filter[1].length;

      ranges.push({
        type: "filter-name",
        from,
        to: from + nameLength + 1,
      });

      ranges.push({
        type: "filter-value",
        from: from + nameLength + 1,
        to: from + value.length,
      });

      continue;
    }

    ranges.push({ type: "text", from, to: from + value.length });
  }

  return ranges;
}

function tokenize(query: string): Token[] {
  const pattern =
    /\s+|AND\b|OR\b|\(|\)|#[\p{L}\p{N}_-]+|(?:created|after|before):[^\s()]+|[^\s()]+/giu;

  const tokens: Token[] = [];

  for (const match of query.matchAll(pattern)) {
    const value = match[0];

    if (/^\s+$/u.test(value)) continue;

    if (/^(AND|OR)$/iu.test(value)) {
      tokens.push({ type: value.toLowerCase() as "and" | "or" });
      continue;
    }

    if (value === "(") {
      tokens.push({ type: "left" });
      continue;
    }

    if (value === ")") {
      tokens.push({ type: "right" });
      continue;
    }

    if (value.startsWith("#")) {
      const tag = value.slice(1).toLowerCase();
      const previous = tokens.at(-1);

      if (previous?.type === "tags") {
        previous.values.push(tag);
      } else {
        tokens.push({ type: "tags", values: [tag] });
      }

      continue;
    }

    const filter = /^(created|after|before):(.+)$/iu.exec(value);

    if (filter) {
      tokens.push({
        type: "filter",
        operator: filter[1].toLowerCase() as "created" | "after" | "before",
        value: filter[2].toLowerCase(),
      });
      continue;
    }

    const previous = tokens.at(-1);

    if (previous?.type === "text") {
      previous.value += ` ${value}`;
    } else {
      tokens.push({ type: "text", value });
    }
  }

  return tokens;
}

class Parser {
  private position = 0;
  private tokens: Token[];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private current(): Token | undefined {
    return this.tokens[this.position];
  }

  private consume(): Token | undefined {
    const token = this.current();

    if (token) this.position++;

    return token;
  }

  private startsExpression(token: Token | undefined): boolean {
    return (
      token?.type === "text" ||
      token?.type === "tags" ||
      token?.type === "filter" ||
      token?.type === "left"
    );
  }

  parse(): ParseResult {
    if (this.tokens.length === 0) {
      return { success: true, expression: null };
    }

    const expression = this.parseOr();

    if (!expression.success) return expression;

    if (this.current()) {
      return { success: false, error: "Unexpected token in query." };
    }

    return expression;
  }

  private parseOr(): ParseResult {
    let left = this.parseAnd();

    if (!left.success) return left;

    while (this.current()?.type === "or") {
      this.consume();

      const right = this.parseAnd();
      if (!right.success) return right;

      left = {
        success: true,
        expression: {
          type: "or",
          left: left.expression!,
          right: right.expression!,
        },
      };
    }

    return left;
  }

  private parseAnd(): ParseResult {
    let left = this.parsePrimary();

    if (!left.success) return left;

    while (true) {
      const token = this.current();

      if (token?.type === "and") {
        this.consume();

        const right = this.parsePrimary();
        if (!right.success) return right;

        left = {
          success: true,
          expression: {
            type: "and",
            left: left.expression!,
            right: right.expression!,
          },
        };

        continue;
      }

      if (this.startsExpression(token)) {
        const right = this.parsePrimary();
        if (!right.success) return right;

        left = {
          success: true,
          expression: {
            type: "and",
            left: left.expression!,
            right: right.expression!,
          },
        };

        continue;
      }

      break;
    }

    return left;
  }

  private parsePrimary(): ParseResult {
    const token = this.consume();

    if (!token) {
      return { success: false, error: "Expected a search expression." };
    }

    if (token.type === "left") {
      const expression = this.parseOr();

      if (!expression.success) return expression;

      if (this.current()?.type !== "right") {
        return { success: false, error: "Missing closing parenthesis." };
      }

      this.consume();
      return expression;
    }

    if (token.type === "right") {
      return { success: false, error: "Empty parentheses are not allowed." };
    }

    if (token.type === "and" || token.type === "or") {
      return { success: false, error: "Expected a search expression." };
    }

    return {
      success: true,
      expression: tokenToSearchExpression(token),
    };
  }
}

function tokenToSearchExpression(token: Token): SearchExpression {
  if (token.type === "text") {
    return { type: "text", value: token.value };
  }

  if (token.type === "tags") {
    return { type: "tags", values: token.values };
  }

  if (token.type === "filter") {
    return {
      type: "filter",
      operator: token.operator,
      value: token.value,
    };
  }

  return { type: "text", value: "" };
}

export type ParseResult =
  | { success: true; expression: SearchExpression | null }
  | { success: false; error: string };

export function parseSearchQuery(query: string): ParseResult {
  return new Parser(tokenize(query)).parse();
}

