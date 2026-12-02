/**
 * Maths in messages (web: remark-math + rehype-katex). `$$ … $$` is a block,
 * drawn by KaTeX in a small web view (MathBlock). `$ … $` sits inside a line
 * of text, where a web view can't go on Android: it is written with Unicode
 * symbols instead (x^2 → x², \alpha → α, \frac{a}{b} → a⁄b), which covers
 * the maths people type in a chat.
 */

const SYMBOLS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ", rho: "ρ", sigma: "σ", varsigma: "ς",
  tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  times: "×", cdot: "·", div: "÷", pm: "±", mp: "∓", ast: "∗", star: "⋆", circ: "∘", bullet: "•",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "∼", simeq: "≃", cong: "≅", propto: "∝",
  ll: "≪", gg: "≫", infty: "∞", partial: "∂", nabla: "∇", forall: "∀", exists: "∃", nexists: "∄", emptyset: "∅", varnothing: "∅",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", supset: "⊃", subseteq: "⊆", supseteq: "⊇", cup: "∪", cap: "∩", setminus: "∖",
  land: "∧", wedge: "∧", lor: "∨", vee: "∨", neg: "¬", lnot: "¬", oplus: "⊕", otimes: "⊗",
  sum: "∑", prod: "∏", int: "∫", iint: "∬", oint: "∮", sqrt: "√",
  to: "→", rightarrow: "→", leftarrow: "←", gets: "←", leftrightarrow: "↔", Rightarrow: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔",
  implies: "⇒", iff: "⇔", mapsto: "↦", uparrow: "↑", downarrow: "↓",
  ldots: "…", cdots: "⋯", dots: "…", vdots: "⋮", ddots: "⋱", prime: "′", degree: "°", angle: "∠", perp: "⊥", parallel: "∥",
  hbar: "ℏ", ell: "ℓ", Re: "ℜ", Im: "ℑ", aleph: "ℵ",
  mathbb: "", mathrm: "", mathit: "", mathbf: "", text: "", textrm: "", operatorname: "", left: "", right: "", displaystyle: "",
  quad: " ", qquad: "  ", ",": " ", ";": " ", ":": " ", "!": "", " ": " ",
  lbrace: "{", rbrace: "}", "{": "{", "}": "}", "%": "%", "$": "$", "#": "#", "&": "&", "_": "_", langle: "⟨", rangle: "⟩",
  lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉", vert: "|", Vert: "‖", mid: "∣",
  sin: "sin", cos: "cos", tan: "tan", log: "log", ln: "ln", exp: "exp", lim: "lim", max: "max", min: "min", det: "det",
};

/** Blackboard bold for \mathbb{R} and friends */
const DOUBLE: Record<string, string> = { R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", P: "ℙ", H: "ℍ" };

const SUPER: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ", x: "ˣ", y: "ʸ", a: "ᵃ", b: "ᵇ", c: "ᶜ", d: "ᵈ", e: "ᵉ",
  k: "ᵏ", m: "ᵐ", o: "ᵒ", p: "ᵖ", t: "ᵗ", T: "ᵀ", "′": "′", "∗": "*",
};
const SUB: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎", a: "ₐ", e: "ₑ", i: "ᵢ", j: "ⱼ", k: "ₖ", m: "ₘ", n: "ₙ", o: "ₒ", r: "ᵣ",
  t: "ₜ", u: "ᵤ", x: "ₓ", h: "ₕ", l: "ₗ", p: "ₚ", s: "ₛ", v: "ᵥ",
};

/** The `{…}` group starting at `i` (or the single character there), and where it ends */
function group(tex: string, i: number): [string, number] {
  while (tex[i] === " ") i++;
  if (tex[i] !== "{") {
    if (tex[i] === "\\") {
      const m = /^\\([a-zA-Z]+|.)/.exec(tex.slice(i));
      if (m) return [m[0], i + m[0].length];
    }
    return [tex[i] ?? "", i + 1];
  }
  let depth = 0;
  for (let j = i; j < tex.length; j++) {
    if (tex[j] === "{") depth++;
    else if (tex[j] === "}" && --depth === 0) return [tex.slice(i + 1, j), j + 1];
  }
  return [tex.slice(i + 1), tex.length];
}

/** Raised or lowered text: Unicode when every character has a form, else ^(…) / _(…) */
function shift(text: string, table: Record<string, string>, mark: "^" | "_"): string {
  const chars = [...text];
  if (chars.length && chars.every((c) => table[c])) return chars.map((c) => table[c]).join("");
  return chars.length === 1 ? `${mark}${text}` : `${mark}(${text})`;
}

/** TeX as plain Unicode text, for maths inside a line */
export function texToUnicode(tex: string): string {
  let out = "";
  let i = 0;
  while (i < tex.length) {
    const c = tex[i];
    if (c === "\\") {
      const m = /^\\([a-zA-Z]+|.)/.exec(tex.slice(i));
      const name = m?.[1] ?? "";
      i += m ? m[0].length : 1;
      if (name === "frac" || name === "dfrac" || name === "tfrac") {
        const [a, afterA] = group(tex, i);
        const [b, afterB] = group(tex, afterA);
        i = afterB;
        const top = texToUnicode(a);
        const bottom = texToUnicode(b);
        const wrap = (s: string) => ([...s].length > 1 ? `(${s})` : s);
        out += `${wrap(top)}⁄${wrap(bottom)}`;
        continue;
      }
      if (name === "sqrt") {
        const [a, after] = group(tex, i);
        i = after;
        const inner = texToUnicode(a);
        out += [...inner].length > 1 ? `√(${inner})` : `√${inner}`;
        continue;
      }
      if (name === "mathbb") {
        const [a, after] = group(tex, i);
        i = after;
        out += [...a].map((ch) => DOUBLE[ch] ?? ch).join("");
        continue;
      }
      if (name in SYMBOLS) {
        out += SYMBOLS[name];
        continue;
      }
      // an unknown command keeps its name, so nothing is silently lost
      out += name.length > 1 ? `\\${name}` : name;
      continue;
    }
    if (c === "^" || c === "_") {
      const [a, after] = group(tex, i + 1);
      i = after;
      out += shift(texToUnicode(a), c === "^" ? SUPER : SUB, c);
      continue;
    }
    if (c === "{" || c === "}") {
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out.replace(/ {2,}/g, " ");
}

/**
 * Where `$…$` is maths in a line, as remark-math reads it: the opening `$`
 * is not followed by a space and the closing one not preceded by one, and a
 * digit right after the closing `$` makes it money, not maths ("$5 and $10").
 * Gives the index of the closing `$`, or -1.
 */
export function inlineMathEnd(text: string, start: number): number {
  if (text[start] !== "$" || text[start + 1] === "$" || /\s/.test(text[start + 1] ?? " ")) return -1;
  for (let j = start + 1; j < text.length; j++) {
    if (text[j] === "\n") return -1;
    if (text[j] === "\\") {
      j++;
      continue;
    }
    if (text[j] !== "$") continue;
    if (/\s/.test(text[j - 1]) || /\d/.test(text[j + 1] ?? "")) continue;
    return j;
  }
  return -1;
}

/** A page that draws one TeX block with KaTeX and reports its height */
export function katexPage(tex: string, colour: string, size: number): string {
  // the TeX goes in as JSON, so nothing in it can close the script
  const source = JSON.stringify(tex).replace(/</g, "\\u003c");
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="${KATEX_CDN}/katex.min.css">
<style>html,body{margin:0;padding:0;background:transparent;color:${colour};font-size:${size}px}
#m{overflow-x:auto;overflow-y:hidden;padding:2px 0}.katex-display{margin:0}</style></head>
<body><div id="m"></div>
<script src="${KATEX_CDN}/katex.min.js"></script>
<script>
var el=document.getElementById("m");
function send(ok){window.ReactNativeWebView.postMessage(JSON.stringify({ok:ok,h:Math.ceil(el.getBoundingClientRect().height)}))}
try{katex.render(${source},el,{displayMode:true,throwOnError:false,output:"html"});send(true)}catch(e){send(false)}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){send(true)});
</script></body></html>`;
}

/** KaTeX, the same version the web app bundles */
export const KATEX_CDN = "https://cdn.jsdelivr.net/npm/katex@0.18.11/dist";
