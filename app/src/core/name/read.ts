/**
 * Reading a name: from what a person typed to a row of the 26 letters, each with two marks — it carries an accent,
 * it begins a new word. Capitals, stray spaces, full stops and apostrophes make no difference; every accent counts as one and the same mark; a
 * hyphen is a space. Greek, Cyrillic, Hebrew, Arabic, Japanese kana and Korean are read by the sound of their letters, by the tables here, so
 * that the same name gives the same snowflake in either writing where the usual spelling is the same (Μαρια, Мария has a letter more). Any
 * other sign (Chinese characters, digits, emoji) is written with its number: five letters, the first of them a marked q, which no name has.
 *
 * What is read this way decides the snowflake (letters.ts), so the tables are part of NAME_VERSION.
 */
export interface Letter {
  /** a … z */
  ch: string;
  accent?: true;
  /** the first letter of a word that is not the first */
  word?: true;
  /** What was typed (one letter may be read as two: ß is s and s, Ш is s and h). */
  from: string;
}
export interface Reading {
  letters: Letter[];
  /** some signs were read by their sound, or by their number */
  by: { sound: boolean; number: boolean };
}

const pairs = (s: string) => new Map(s.trim().split(/\s+/).map((p) => { const k = p.indexOf('='); return [p.slice(0, k), p.slice(k + 1)] as const; }));
// (an apostrophe behind a letter: read with the mark)
const LATIN = pairs("ß=ss' æ=a'e œ=o'e ø=o' ł=l' đ=d' ð=d'h þ=th' ı=i' ŋ=n'g ħ=h' ŧ=t' ə=e' ĸ=k' ſ=s ƒ=f'");
const GREEK = pairs("α=a β=v γ=g δ=d ε=e ζ=z η=i' θ=th ι=i κ=k λ=l μ=m ν=n ξ=x ο=o π=p ρ=r σ=s ς=s τ=t υ=y φ=f χ=ch ψ=ps ω=o'");
const CYRILLIC = pairs("а=a б=b в=v г=g д=d е=e ё=yo ж=zh з=z и=i й=y' к=k л=l м=m н=n о=o п=p р=r с=s т=t у=u ф=f х=kh ц=ts ч=ch ш=sh щ=shch ъ= ы=y ь= э=e' ю=yu я=ya і=i' ї=yi є=ye ґ=g' ў=u' ј=j љ=lj њ=nj ћ=c' ђ=d' џ=dz ѓ=gj ќ=kj ѕ=dz'");
const HEBREW = pairs("א=a ב=b ג=g ד=d ה=h ו=v ז=z ח=ch ט=t' י=y כ=k ך=k ל=l מ=m ם=m נ=n ן=n ס=s' ע=a' פ=p ף=p צ=ts ץ=ts ק=q ר=r ש=sh ת=t");
const ARABIC = pairs("ا=a أ=a' إ=i' آ=aa ٱ=a ب=b ت=t ث=th ج=j ح=h' خ=kh د=d ذ=dh ر=r ز=z س=s ش=sh ص=s' ض=d' ط=t' ظ=z' ع=e' غ=gh ف=f ق=q ك=k ک=k ل=l م=m ن=n ه=h و=w ؤ=w' ي=y ی=y ى=y' ئ=y'e ة=e ء= پ=p چ=ch ژ=zh گ=g");
const KANA = pairs('あ=a い=i う=u え=e お=o か=ka き=ki く=ku け=ke こ=ko さ=sa し=shi す=su せ=se そ=so た=ta ち=chi つ=tsu て=te と=to な=na に=ni ぬ=nu ね=ne の=no は=ha ひ=hi ふ=fu へ=he ほ=ho ま=ma み=mi む=mu め=me も=mo や=ya ゆ=yu よ=yo ら=ra り=ri る=ru れ=re ろ=ro わ=wa ゐ=wi ゑ=we を=wo ん=n が=ga ぎ=gi ぐ=gu げ=ge ご=go ざ=za じ=ji ず=zu ぜ=ze ぞ=zo だ=da ぢ=di づ=du で=de ど=do ば=ba び=bi ぶ=bu べ=be ぼ=bo ぱ=pa ぴ=pi ぷ=pu ぺ=pe ぽ=po ゔ=vu ぁ=a ぃ=i ぅ=u ぇ=e ぉ=o ゎ=wa');
const SMALL_Y = pairs('ゃ=ya ゅ=yu ょ=yo');
const KOREAN = {
  first: 'g kk n d tt r m b pp s ss - j jj ch k t p h'.split(' '),
  vowel: 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i'.split(' '),
  last: '- g kk gs n nj nh d l lg lm lb ls lt lp lh m b bs s ss ng j ch k t p h'.split(' '),
};

const BREAK = /[\s\-\u2010-\u2015_/&+,;\u30fb\u00b7]/u;
const SILENT = /[.'\u2019\u2018\u02bc\u02bb`\u00b4"\u201c\u201d\u201e\u00ab\u00bb()[\]{}!?:\u200b-\u200f\ufeff\u0640]/u;
/** Vowel points of Hebrew and Arabic: hardly ever written in a name. */
const POINTS = /[\u0591-\u05c7\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/u;
/** An accent that comes as a sign of its own behind its letter. */
const MARKS = /[\u0300-\u036f\u3099\u309a]/u;

export function readName(typed: string): Reading {
  const out: Letter[] = [], by = { sound: false, number: false };
  let word = false, stop = false;
  const say = (letters: string, from: string) => {
    for (const c of letters) {
      if (c === "'") { out[out.length - 1].accent = true; continue; }
      if (stop) { stop = false; if (!/[aeiou]/.test(c)) out.push({ ch: c, from: 'っ' }); }
      out.push({ ch: c, from, ...(word && out.length ? { word: true as const } : {}) });
      word = false;
    }
  };
  for (const c of typed.normalize('NFC').toLowerCase().normalize('NFC')) {
    if (BREAK.test(c)) { word = true; continue; }
    if (SILENT.test(c) || POINTS.test(c)) continue;
    const last = out[out.length - 1];
    if (MARKS.test(c)) { if (last && last.ch !== 'q') last.accent = true; continue; }
    const cp = c.codePointAt(0)!;
    const latin = LATIN.get(c);
    if (latin !== undefined) { say(latin, c); continue; }
    if (cp >= 0x370 && cp <= 0x3ff || cp >= 0x1f00 && cp <= 0x1fff) {
      // (the stress mark of Greek is spelling, not another letter)
      const g = GREEK.get(c.normalize('NFD')[0]);
      if (g !== undefined) { say(g, c); by.sound = true; continue; }
    }
    const read = CYRILLIC.get(c) ?? HEBREW.get(c) ?? ARABIC.get(c);
    if (read !== undefined) { say(read, c); by.sound = true; continue; }
    if (cp >= 0xac00 && cp <= 0xd7a3) {
      const s = cp - 0xac00, part = (l: readonly string[], i: number) => (l[i] === '-' ? '' : l[i]);
      say(part(KOREAN.first, Math.floor(s / 588)) + part(KOREAN.vowel, Math.floor((s % 588) / 28)) + part(KOREAN.last, s % 28), c);
      by.sound = true; continue;
    }
    const kana = cp >= 0x30a1 && cp <= 0x30f6 ? String.fromCodePoint(cp - 0x60) : c;
    if (kana === 'っ') { stop = true; by.sound = true; continue; }
    if (c === 'ー') { if (last) last.accent = true; continue; }
    if (SMALL_Y.has(kana)) {
      // きゃ is kya, しゃ is sha
      const y = SMALL_Y.get(kana)!;
      const before = out[out.length - 2];
      if (last?.ch === 'i') { out.pop(); say(before && 'hj'.includes(before.ch) && before.from === last.from ? y.slice(1) : y, c); } else say(y, c);
      continue;
    }
    if (KANA.has(kana)) { say(KANA.get(kana)!, c); by.sound = true; continue; }
    // a letter of the Latin alphabet, with or without marks
    const plain = c.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/gu, '');
    if (/^[a-z]+$/.test(plain)) { say(plain, c); if (plain !== c && c.normalize('NFD').length > 1 && plain !== 'q') out[out.length - 1].accent = true; continue; }
    if (cp < 26 ** 4) {
      let n = cp, code = '';
      for (let k = 0; k < 4; k++) { code = String.fromCharCode(97 + (n % 26)) + code; n = Math.floor(n / 26); }
      say(`q'${code}`, c); by.number = true;
    }
  }
  return { letters: out, by };
}

/** The row of letters as one word that says it all: marks as ' behind the letter, words apart by a space. Two names with the same key are one name here. */
export const keyOf = (l: readonly Letter[]): string => l.map((x) => `${x.word ? ' ' : ''}${x.ch}${x.accent ? "'" : ''}`).join('');
