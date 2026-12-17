export type ContentSegment = {
  kind: "prose" | "code";
  text: string;
};

export type CodeTokenType = "keyword" | "builtin" | "string" | "number" | "comment" | "operator" | "plain";

export type CodeToken = {
  type: CodeTokenType;
  value: string;
};

const CODE_LINE_START_RE =
  /^(?:[ \t]+\S|(?:def|class|import|from|return|if|elif|else:|for|while|try:|except|with|print|SELECT|DELETE|INSERT|UPDATE|CREATE|ALTER|DROP|TRUNCATE|WITH|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|FULL|GROUP|ORDER|HAVING|PARTITION|ON)\b)/;

const CODE_ASSIGN_OR_CALL_RE =
  /(?:^[A-Za-z_][A-Za-z0-9_]*(?:\[[^\]]+\])?\s*=|^[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*\(|\bOVER\s*\()/;

function isCodeBlock(block: string): boolean {
  const lines = block.split("\n");
  if (lines.length === 1) {
    const line = lines[0].trim();
    if (!line) return false;
    // Plain English questions ending with '?' are prose even if they mention terms like SELECT or filter()
    if (/\?$/.test(line) && !/[=;]/.test(line) && !/^[A-Za-z_]+\(/.test(line)) return false;
    return CODE_LINE_START_RE.test(lines[0]) || CODE_ASSIGN_OR_CALL_RE.test(line);
  }
  return lines.some((l) => CODE_LINE_START_RE.test(l) || CODE_ASSIGN_OR_CALL_RE.test(l.trim()));
}

/**
 * Splits mixed prose + Python/SQL text into ordered prose and code segments
 * while preserving exact whitespace, newlines, and leading indentation.
 */
export function splitQuestionContent(text: string): ContentSegment[] {
  if (!text) return [];
  const rawBlocks = text.split(/\n\s*\n/);
  const segments: ContentSegment[] = [];

  for (const raw of rawBlocks) {
    if (!raw.trim()) continue;
    const kind: "prose" | "code" = isCodeBlock(raw) ? "code" : "prose";
    const prev = segments[segments.length - 1];
    if (prev && prev.kind === "code" && kind === "code") {
      prev.text = `${prev.text}\n\n${raw}`;
    } else {
      segments.push({ kind, text: raw });
    }
  }

  return segments.length > 0 ? segments : [{ kind: "prose", text }];
}

const SQL_CLAUSE_START_RE =
  /^(?:SELECT|FROM|WHERE|GROUP\s+BY|HAVING|ORDER\s+BY|PARTITION\s+BY|ON|JOIN|LEFT\s+JOIN|RIGHT\s+JOIN|INNER\s+JOIN|DELETE\s+DATABASE|DROP\s+TABLE|ALTER\s+TABLE|TRUNCATE\s+TABLE|COUNT\(|SUM\(|AVG\(|MIN\(|MAX\(|ROW_NUMBER\(|DENSE_RANK\(|RANK\(|LAG\(|LEAD\()/;

const PROSE_AFTER_KEYWORD_RE =
  /^(?:SELECT|DELETE|DROP|TRUNCATE|ALTER|WHERE|HAVING|ON|FROM|JOIN)\s+[a-z]{2,}\b/;

/**
 * Returns true when an option string should be rendered in monospace (multi-line
 * code blocks, single-line SQL/Python expressions, Excel formulas, or tuples/lists).
 */
export function isCodeOption(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (t.includes("\n")) return true;
  if (t.startsWith("=") || t === "#DIV/0!") return true;

  // Reject natural-language explanations that start with a SQL keyword (e.g. "DELETE removes...")
  if (PROSE_AFTER_KEYWORD_RE.test(t) && !/[=<>():[\]]/.test(t)) return false;

  // SQL statements, clauses, or window functions
  if (SQL_CLAUSE_START_RE.test(t) || /\bOVER\s*\(/.test(t)) return true;

  // Assignments or comparisons like "rn > 2", "x = df.filter(...)"
  if (/^[A-Za-z_][A-Za-z0-9_]*\s*(?:<=|>=|<>|!=|=|<|>)\s*\S/.test(t)) return true;

  // Python tuple/list/bracket expressions like "('Sales', 1)", "[1, 2] [1, 2, 9]", "(x < q1) | (x > q3)"
  if (/^[\[(].*[\])]$/.test(t) && /[,[\]()=<>|&'"]/.test(t)) return true;

  // Dotted identifiers / method calls like "pd.concat", "df.coalesce(10)", "filter()", "s.lower().strip()"
  if (/^[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*(?:\(.*\))?$/.test(t)) return true;
  if (/[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*\(/.test(t)) return true;
  if (/^(?:''|"")\./.test(t)) return true;
  if (/\b[A-Za-z_][A-Za-z0-9_]*\(\)/.test(t)) return true;

  // Arithmetic / expression starting with number + operator + function/identifier
  if (/^\d+(?:\.\d+)?\s*[*+\-/]\s*[A-Za-z_]/.test(t)) return true;

  return false;
}

const PY_KEYWORDS = new Set([
  "False", "None", "True", "and", "as", "assert", "async", "await", "break",
  "class", "continue", "def", "del", "elif", "else", "except", "finally",
  "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal",
  "not", "or", "pass", "raise", "return", "try", "while", "with", "yield",
]);

const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "JOIN", "INNER", "LEFT", "RIGHT", "FULL", "OUTER",
  "CROSS", "ON", "AS", "IN", "IS", "NULL", "NOT", "AND", "OR", "BY", "GROUP",
  "HAVING", "ORDER", "PARTITION", "OVER", "DESC", "ASC", "CASE", "WHEN", "THEN",
  "ELSE", "END", "DELETE", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "CREATE",
  "ALTER", "DROP", "TRUNCATE", "TABLE", "DATABASE", "DISTINCT", "LIMIT", "EXISTS",
]);

const BUILTINS = new Set([
  "print", "len", "int", "str", "float", "bool", "list", "dict", "set", "tuple",
  "abs", "min", "max", "sum", "enumerate", "range", "next", "zip", "map", "filter",
  "Counter", "COUNT", "SUM", "AVG", "MIN", "MAX", "ROW_NUMBER", "DENSE_RANK",
  "RANK", "LAG", "LEAD", "COALESCE",
]);

const TOKEN_RE =
  /(#[^\n]*|--[^\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|<=|>=|<>|!=|==|[*+\-/<>=|&~]+|\s+|[^\sA-Za-z0-9_'"]+)/g;

/**
 * Lightweight, pure-TS Python/SQL tokenizer preserving exact whitespace and characters.
 */
export function tokenizeCode(code: string): CodeToken[] {
  if (!code) return [];
  const tokens: CodeToken[] = [];
  let match: RegExpExecArray | null;
  TOKEN_RE.lastIndex = 0;

  while ((match = TOKEN_RE.exec(code)) !== null) {
    const value = match[0];
    let type: CodeTokenType = "plain";

    if (value.startsWith("#") || value.startsWith("--")) {
      type = "comment";
    } else if (value.startsWith("'") || value.startsWith('"')) {
      type = "string";
    } else if (/^\d/.test(value)) {
      type = "number";
    } else if (/^[A-Za-z_]/.test(value)) {
      if (PY_KEYWORDS.has(value) || SQL_KEYWORDS.has(value)) {
        type = "keyword";
      } else if (BUILTINS.has(value)) {
        type = "builtin";
      }
    } else if (/^[<=|&>*+\-/~!]/.test(value)) {
      type = "operator";
    }

    tokens.push({ type, value });
  }

  return tokens;
}
