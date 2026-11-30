/**
 * Code highlighting for fenced code blocks with a language (```js …```),
 * as the web does with highlight.js (rehype-highlight, its "common" set).
 * The phone adds no library for it: this is a small tokenizer that knows
 * the everyday languages well enough to colour keywords, strings, numbers,
 * comments, function names and the like. Anything it does not know stays a
 * plain block, as on the web. Colours: ./codeColours (GitHub Dark).
 */

export type CodeKind =
  | "keyword"
  | "title"
  | "attr"
  | "number"
  | "literal"
  | "variable"
  | "meta"
  | "string"
  | "regexp"
  | "builtin"
  | "comment"
  | "name"
  | "section"
  | "bullet"
  | "addition"
  | "deletion";

/** A run of code; `k` is what it is (none: plain text) */
export type CodeToken = { v: string; k?: CodeKind };

type Lang = {
  keywords: Set<string>;
  literals?: Set<string>;
  builtins?: Set<string>;
  /** line comments */
  line?: string[];
  /** block comments */
  block?: [string, string][];
  /** string quotes; ` and triple quotes may span lines */
  quotes: string[];
  triple?: boolean;
  /** `$name` and `${…}` are variables (shell, PHP) */
  dollar?: boolean;
  /** `@name` is an annotation or decorator */
  at?: boolean;
  /** keywords in any case (SQL) */
  caseless?: boolean;
  /** `'a'` is a lifetime, not a string, when not closed right after one character (Rust) */
  lifetimes?: boolean;
};

const words = (text: string) => new Set(text.split(/\s+/).filter(Boolean));

const C_LINE = ["//"];
const C_BLOCK: [string, string][] = [["/*", "*/"]];

const JS: Lang = {
  keywords: words(
    "as async await break case catch class const continue debugger default delete do else enum export extends finally for from function get if implements import in instanceof interface let new of package private protected public readonly return set static super switch this throw try type typeof var void while with yield declare namespace abstract keyof satisfies infer",
  ),
  literals: words("true false null undefined NaN Infinity"),
  builtins: words("console window document globalThis Math JSON Object Array String Number Boolean Promise Map Set Date RegExp Error Symbol BigInt parseInt parseFloat require module exports process setTimeout setInterval fetch"),
  line: C_LINE,
  block: C_BLOCK,
  quotes: ['"', "'", "`"],
  at: true,
};

const PYTHON: Lang = {
  keywords: words("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case"),
  literals: words("True False None"),
  builtins: words("print len range open str int float list dict set tuple bool type isinstance super object enumerate zip map filter sorted min max sum abs any all input self cls"),
  line: ["#"],
  quotes: ['"', "'"],
  triple: true,
  at: true,
};

const SHELL: Lang = {
  keywords: words("if then else elif fi for while until do done case esac in function return local export select time"),
  literals: words("true false"),
  builtins: words("echo cd ls cat grep sed awk printf read source exit set unset alias sudo rm cp mv mkdir chmod chown curl wget git npm npx bun yarn pnpm docker kill test"),
  line: ["#"],
  quotes: ['"', "'"],
  dollar: true,
};

const C_FAMILY_KEYWORDS =
  "auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while bool class namespace template typename public private protected virtual override final new delete this throw try catch using operator friend constexpr nullptr";

const C: Lang = {
  keywords: words(C_FAMILY_KEYWORDS),
  literals: words("true false NULL nullptr"),
  builtins: words("std printf scanf malloc free cout cin endl string vector map size_t"),
  line: C_LINE,
  block: C_BLOCK,
  quotes: ['"', "'"],
};

const JAVA: Lang = {
  keywords: words(
    "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record sealed permits yield",
  ),
  literals: words("true false null"),
  builtins: words("String System Object Integer List Map ArrayList HashMap Math Exception"),
  line: C_LINE,
  block: C_BLOCK,
  quotes: ['"', "'"],
  at: true,
};

const KOTLIN: Lang = {
  ...JAVA,
  keywords: words("as break class continue do else for fun if in interface is null object package return super this throw try typealias typeof val var when while by catch constructor data enum finally get import init inner internal open out override private protected public sealed set suspend companion lateinit"),
  quotes: ['"', "'"],
};

const CSHARP: Lang = {
  keywords: words(
    "abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw try typeof uint ulong unchecked unsafe ushort using virtual void volatile while var async await record get set init",
  ),
  literals: words("true false null"),
  builtins: words("Console Math String List Dictionary Task"),
  line: C_LINE,
  block: C_BLOCK,
  quotes: ['"', "'"],
};

const GO: Lang = {
  keywords: words("break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var"),
  literals: words("true false nil iota"),
  builtins: words("append cap close complex copy delete imag len make new panic print println real recover string int int64 float64 bool byte rune error fmt"),
  line: C_LINE,
  block: C_BLOCK,
  quotes: ['"', "'", "`"],
};

const RUST: Lang = {
  keywords: words("as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while"),
  literals: words("true false None Some Ok Err"),
  builtins: words("String Vec Option Result Box println print format vec panic assert assert_eq i32 i64 u8 u32 u64 usize f32 f64 bool str char"),
  line: C_LINE,
  block: C_BLOCK,
  quotes: ['"', "'"],
  lifetimes: true,
};

const SWIFT: Lang = {
  keywords: words("associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch is super self Self throw throws try async await some any"),
  literals: words("true false nil"),
  builtins: words("print String Int Double Bool Array Dictionary Optional"),
  line: C_LINE,
  block: C_BLOCK,
  quotes: ['"'],
  at: true,
};

const PHP: Lang = {
  keywords: words("abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile extends final finally fn for foreach function global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while xor yield"),
  literals: words("true false null TRUE FALSE NULL"),
  line: ["//", "#"],
  block: C_BLOCK,
  quotes: ['"', "'"],
  dollar: true,
};

const RUBY: Lang = {
  keywords: words("alias and begin break case class def defined do else elsif end ensure for if in module next not or redo rescue retry return self super then undef unless until when while yield require attr_accessor"),
  literals: words("true false nil"),
  builtins: words("puts print p require_relative"),
  line: ["#"],
  quotes: ['"', "'"],
};

const LUA: Lang = {
  keywords: words("and break do else elseif end for function goto if in local not or repeat return then until while"),
  literals: words("true false nil"),
  builtins: words("print pairs ipairs require table string math type tostring tonumber"),
  line: ["--"],
  block: [["--[[", "]]"]],
  quotes: ['"', "'"],
};

const SQL: Lang = {
  keywords: words(
    "select from where and or not insert into values update set delete create table drop alter add index primary key foreign references join left right inner outer full on as group by order having limit offset distinct union all exists in is null like between case when then else end default unique view with returning asc desc if begin commit rollback transaction",
  ),
  literals: words("true false null"),
  builtins: words("count sum avg min max coalesce now cast varchar int integer text boolean date timestamp serial"),
  line: ["--"],
  block: C_BLOCK,
  quotes: ["'", '"'],
  caseless: true,
};

const JSON_LANG: Lang = { keywords: new Set(), literals: words("true false null"), quotes: ['"'], line: C_LINE, block: C_BLOCK };

const LANGS: Record<string, Lang> = {
  js: JS,
  javascript: JS,
  jsx: JS,
  mjs: JS,
  cjs: JS,
  ts: JS,
  typescript: JS,
  tsx: JS,
  py: PYTHON,
  python: PYTHON,
  sh: SHELL,
  bash: SHELL,
  shell: SHELL,
  zsh: SHELL,
  console: SHELL,
  c: C,
  h: C,
  cpp: C,
  "c++": C,
  cc: C,
  hpp: C,
  java: JAVA,
  kotlin: KOTLIN,
  kt: KOTLIN,
  cs: CSHARP,
  csharp: CSHARP,
  "c#": CSHARP,
  go: GO,
  golang: GO,
  rust: RUST,
  rs: RUST,
  swift: SWIFT,
  php: PHP,
  rb: RUBY,
  ruby: RUBY,
  lua: LUA,
  sql: SQL,
  json: JSON_LANG,
  jsonc: JSON_LANG,
};

const SPECIAL = new Set(["html", "xml", "svg", "css", "scss", "less", "diff", "patch", "yaml", "yml", "md", "markdown", "ini", "toml"]);

/** Whether a language is coloured (other blocks stay plain, as on the web) */
export function knowsLanguage(lang: string | undefined): boolean {
  const l = lang?.toLowerCase();
  return !!l && (l in LANGS || SPECIAL.has(l));
}

/** Collects runs, joining plain ones next to each other */
class Out {
  list: CodeToken[] = [];
  add(v: string, k?: CodeKind) {
    if (!v) return;
    const last = this.list[this.list.length - 1];
    if (last && last.k === k) last.v += v;
    else this.list.push(k ? { v, k } : { v });
  }
}

const IDENT = /[A-Za-z_][\w]*/y;
const NUMBER = /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[a-zA-Z]*/y;
const TITLE_AFTER = new Set(["function", "def", "fn", "func", "fun", "class", "struct", "interface", "enum", "trait", "impl", "type", "record", "protocol", "extension", "object"]);

function scanString(text: string, at: number, quote: string, multiline: boolean): number {
  let i = at + quote.length;
  while (i < text.length) {
    const c = text[i];
    if (c === "\\") {
      i += 2;
      continue;
    }
    if (text.startsWith(quote, i)) return i + quote.length;
    if (c === "\n" && !multiline) return i;
    i++;
  }
  return i;
}

function generic(text: string, lang: Lang): CodeToken[] {
  const out = new Out();
  let i = 0;
  let previousWord = "";
  while (i < text.length) {
    const c = text[i];
    // comments
    const line = lang.line?.find((m) => text.startsWith(m, i));
    const block = lang.block?.find(([open]) => text.startsWith(open, i));
    if (block) {
      const end = text.indexOf(block[1], i + block[0].length);
      const stop = end < 0 ? text.length : end + block[1].length;
      out.add(text.slice(i, stop), "comment");
      i = stop;
      continue;
    }
    if (line && !(lang.dollar && text[i - 1] === "$")) {
      const end = text.indexOf("\n", i);
      const stop = end < 0 ? text.length : end;
      out.add(text.slice(i, stop), "comment");
      i = stop;
      continue;
    }
    // strings
    if (lang.triple && (text.startsWith('"""', i) || text.startsWith("'''", i))) {
      const stop = scanString(text, i, text.slice(i, i + 3), true);
      out.add(text.slice(i, stop), "string");
      i = stop;
      continue;
    }
    if (lang.quotes.includes(c)) {
      if (lang.lifetimes && c === "'" && !/^'(?:\\.|[^\\'])'/.test(text.slice(i, i + 4))) {
        // 'a lifetime
        const m = /'[A-Za-z_]\w*/y;
        m.lastIndex = i;
        const found = m.exec(text);
        if (found) {
          out.add(found[0], "meta");
          i += found[0].length;
          continue;
        }
      }
      const stop = scanString(text, i, c, c === "`");
      const value = text.slice(i, stop);
      // a JSON key, or a key in an object literal
      const after = /^\s*:/.test(text.slice(stop, stop + 8));
      out.add(value, lang === JSON_LANG && after ? "attr" : "string");
      i = stop;
      continue;
    }
    // $variables
    if (lang.dollar && c === "$") {
      const m = /\$(?:\{[^}\n]*\}|[A-Za-z_]\w*|[0-9#?@*!$-])/y;
      m.lastIndex = i;
      const found = m.exec(text);
      if (found) {
        out.add(found[0], "variable");
        i += found[0].length;
        continue;
      }
    }
    // @decorators
    if (lang.at && c === "@" && /[A-Za-z_]/.test(text[i + 1] ?? "")) {
      IDENT.lastIndex = i + 1;
      const found = IDENT.exec(text);
      if (found) {
        out.add(`@${found[0]}`, "meta");
        i += found[0].length + 1;
        continue;
      }
    }
    // numbers (not inside a word)
    if (/[0-9]/.test(c) && !/[\w$]/.test(text[i - 1] ?? "")) {
      NUMBER.lastIndex = i;
      const found = NUMBER.exec(text);
      if (found) {
        out.add(found[0], "number");
        i += found[0].length;
        continue;
      }
    }
    // words
    if (/[A-Za-z_]/.test(c) && !/[\w$]/.test(text[i - 1] ?? "")) {
      IDENT.lastIndex = i;
      const word = IDENT.exec(text)![0];
      const key = lang.caseless ? word.toLowerCase() : word;
      let kind: CodeKind | undefined;
      if (lang.keywords.has(key)) kind = "keyword";
      else if (lang.literals?.has(key)) kind = "literal";
      else if (TITLE_AFTER.has(previousWord)) kind = "title";
      else if (lang.builtins?.has(key)) kind = "builtin";
      else if (/^\s*\(/.test(text.slice(i + word.length, i + word.length + 4)) && lang !== SQL) kind = "title";
      out.add(word, kind);
      previousWord = word;
      i += word.length;
      continue;
    }
    if (!/\s/.test(c)) previousWord = "";
    out.add(c);
    i++;
  }
  return out.list;
}

/** HTML and XML: tags, their attributes and values, comments */
function markup(text: string): CodeToken[] {
  const out = new Out();
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("<!--", i)) {
      const end = text.indexOf("-->", i);
      const stop = end < 0 ? text.length : end + 3;
      out.add(text.slice(i, stop), "comment");
      i = stop;
      continue;
    }
    const tag = /<\/?([A-Za-z][\w:.-]*)|<[!?][A-Za-z]*/y;
    tag.lastIndex = i;
    const open = text[i] === "<" ? tag.exec(text) : null;
    if (open) {
      if (open[1]) {
        out.add(open[0].slice(0, open[0].length - open[1].length));
        out.add(open[1], "name");
      } else out.add(open[0], "meta");
      i += open[0].length;
      // attributes up to the end of the tag
      while (i < text.length && text[i] !== ">") {
        const attr = /[^\s=>"'/]+/y;
        attr.lastIndex = i;
        const a = attr.exec(text);
        if (a) {
          out.add(a[0], "attr");
          i += a[0].length;
          continue;
        }
        if (text[i] === '"' || text[i] === "'") {
          const stop = scanString(text, i, text[i], true);
          out.add(text.slice(i, stop), "string");
          i = stop;
          continue;
        }
        out.add(text[i]);
        i++;
      }
      if (text[i] === ">") {
        out.add(">");
        i++;
      }
      continue;
    }
    out.add(text[i]);
    i++;
  }
  return out.list;
}

/** CSS: selectors, properties, values, comments, @rules */
function css(text: string): CodeToken[] {
  const out = new Out();
  let i = 0;
  let depth = 0;
  let inValue = false;
  while (i < text.length) {
    const c = text[i];
    if (text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i + 2);
      const stop = end < 0 ? text.length : end + 2;
      out.add(text.slice(i, stop), "comment");
      i = stop;
      continue;
    }
    if (c === '"' || c === "'") {
      const stop = scanString(text, i, c, false);
      out.add(text.slice(i, stop), "string");
      i = stop;
      continue;
    }
    if (c === "{") depth++;
    if (c === "}") depth = Math.max(0, depth - 1);
    if (c === "{" || c === "}" || c === ";") inValue = false;
    if (c === ":" && depth > 0) inValue = true;
    const word = /@?[A-Za-z_-][\w-]*|#[\w-]+|\.[A-Za-z_-][\w-]*|-?\d*\.?\d+(?:[a-z%]+)?/y;
    word.lastIndex = i;
    const m = /[\s{};:,()]/.test(c) ? null : word.exec(text);
    if (m) {
      const v = m[0];
      const kind: CodeKind | undefined = v.startsWith("@")
        ? "keyword"
        : /^-?\d|^\.\d/.test(v)
          ? "number"
          : depth === 0 || (!inValue && /^[#.]/.test(v))
            ? v.startsWith("#") || v.startsWith(".")
              ? "attr"
              : "name"
            : inValue
              ? v.startsWith("#")
                ? "number"
                : undefined
              : "attr";
      out.add(v, kind);
      i += v.length;
      continue;
    }
    out.add(c);
    i++;
  }
  return out.list;
}

/** Line by line: diff, YAML / INI / TOML, Markdown */
function lines(text: string, lang: string): CodeToken[] {
  const out = new Out();
  text.split("\n").forEach((line, n) => {
    if (n) out.add("\n");
    if (lang === "diff" || lang === "patch") {
      if (/^(\+\+\+|---)/.test(line)) out.add(line, "meta");
      else if (line.startsWith("+")) out.add(line, "addition");
      else if (line.startsWith("-")) out.add(line, "deletion");
      else if (line.startsWith("@@")) out.add(line, "meta");
      else out.add(line);
      return;
    }
    if (lang === "md" || lang === "markdown") {
      if (/^#{1,6}\s/.test(line)) out.add(line, "section");
      else {
        const m = /^(\s*(?:[-*+]|\d+\.)\s)(.*)$/.exec(line);
        if (m) {
          out.add(m[1], "bullet");
          out.add(m[2]);
        } else out.add(line);
      }
      return;
    }
    // yaml, ini, toml
    const comment = /^\s*[#;]/.test(line);
    if (comment) return out.add(line, "comment");
    if (/^\s*\[[^\]]*\]\s*$/.test(line)) return out.add(line, "section");
    const m = /^(\s*-?\s*)([\w.\-"' ]+?)(\s*[:=])(.*)$/.exec(line);
    if (!m) return out.add(line);
    out.add(m[1]);
    out.add(m[2], "attr");
    out.add(m[3]);
    const value = m[4];
    const v = value.trim();
    if (/^["'].*["']$/.test(v)) out.add(value, "string");
    else if (/^-?\d[\d_.]*$/.test(v)) out.add(value, "number");
    else if (/^(true|false|null|yes|no|on|off|~)$/i.test(v)) out.add(value, "literal");
    else out.add(value, v.startsWith("#") ? "comment" : "string");
  });
  return out.list;
}

/** The coloured runs of a code block, or undefined for a language it does not know */
export function highlight(code: string, language: string | undefined): CodeToken[] | undefined {
  const lang = language?.toLowerCase();
  if (!lang) return undefined;
  if (lang in LANGS) return generic(code, LANGS[lang]);
  if (lang === "html" || lang === "xml" || lang === "svg") return markup(code);
  if (lang === "css" || lang === "scss" || lang === "less") return css(code);
  if (SPECIAL.has(lang)) return lines(code, lang);
  return undefined;
}
