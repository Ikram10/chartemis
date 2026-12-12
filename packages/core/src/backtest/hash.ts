/**
 * `rule_hash` (Phase 6, Q177): a deterministic hash of a graded trade's rule **structure**, so
 * graded trades can be grouped into cohorts "graded on the same rules".
 *
 * It covers only what can change a score or verdict, from the stored snapshot (never the model as it
 * is now, non-negotiable 3):
 * - the model id and its pass mark;
 * - the scored rules (Check and Hard rule): id, kind, applies-to and the group they sit in;
 * - each graded section (id), and each other group that holds a scored rule (id, not graded), since
 *   a hard rule there still makes a Rule break and a model with no sections scores "% of rules followed".
 *
 * Left out on purpose (Q184, Ikram, 2 Dec 2026): Info rules and Mistakes tags, so adding a diagnostic
 * prompt or tag never splits an active cohort; an ungraded group with no scored rule; rule and group
 * text (a reworded rule keeps its history, Q-D); order (sorted by id); results, reasons and the
 * model's name. When a scored rule's wording changes, the editor asks whether the trading condition
 * changed (Q177 reopened, Ikram 12 Dec 2026): if so the rule is replaced by a new id, which starts a
 * new cohort here; a clearer wording keeps the id and the cohort.
 *
 * A scored rule added, archived, moved, or changed in kind (Info to scored included) or applies-to
 * gives a new hash; so does a changed pass mark or graded flag. It is computed on read, so grades saved before Phase 6
 * need no backfill. Pure TypeScript (no Node crypto), so it runs in the browser and in tests.
 */

import type { GradeSnapshot } from "../models/snapshot";
import { activeGroups, type TradingModel } from "../models/types";

export type HashableSnapshot = Pick<GradeSnapshot, "model" | "groups">;

const byId = <T extends { readonly id: string }>(a: T, b: T): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The canonical text the hash is taken of. Exported for tests and for debugging a cohort split. */
export function ruleStructure(snapshot: HashableSnapshot): string {
  // A snapshot rebuilt without its pass mark would hash as "no pass mark" and hide a pass-mark edit.
  if (snapshot.model.passMark === undefined) throw new TypeError("rule_hash needs the stored snapshot's pass mark");
  const groups = [...snapshot.groups]
    .sort(byId)
    .map((g) => {
      const scored = g.rules.filter((r) => r.kind !== "info");
      if (!g.graded && scored.length === 0) return null;
      if (scored.some((r) => r.appliesTo === undefined)) throw new TypeError("rule_hash needs each rule's applies-to");
      return [g.id, g.graded ? 1 : 0, [...scored].sort(byId).map((r) => [r.id, r.kind, r.appliesTo])];
    })
    .filter((g) => g !== null);
  return JSON.stringify(["rule_hash/2", snapshot.model.id, snapshot.model.passMark, groups]);
}

/** A short hex digest (the first 16 hex characters of SHA-256) of the snapshot's rule structure. */
export function ruleHash(snapshot: HashableSnapshot): string {
  return sha256Hex(ruleStructure(snapshot)).slice(0, 16);
}

/**
 * The hash of a model's **present** rules (Q193, Ikram, 4 Dec 2026): the cohort a trade graded now
 * would fall in. It reads the same parts `snapshotOf` stores (active groups and active rules, the pass
 * mark), so a grade saved on the present rules always hashes the same (a drift test checks it).
 * Only for finding the active cohort: cohorts themselves are always hashed from stored snapshots.
 */
export function presentRuleHash(model: Pick<TradingModel, "id" | "passMark" | "groups">): string {
  return ruleHash({
    model: { id: model.id, name: "", passMark: model.passMark },
    groups: activeGroups(model as TradingModel).map((g) => ({
      id: g.id,
      title: "",
      graded: g.graded,
      rules: g.rules.map((r) => ({ id: r.id, text: "", kind: r.kind, appliesTo: r.appliesTo, mistakeTag: null, result: "na" as const })),
    })),
  });
}

// SHA-256 (FIPS 180-4) over the UTF-8 bytes of a string.
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
  0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
  0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** UTF-8 bytes without TextEncoder (core has no DOM lib); a lone surrogate becomes U+FFFD, as TextEncoder does. */
function utf8(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      } else c = 0xfffd;
    } else if (c >= 0xdc00 && c <= 0xdfff) c = 0xfffd;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

export function sha256Hex(text: string): string {
  const bytes = utf8(text);
  const bitLength = bytes.length * 8;
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(padded.length - 4, bitLength >>> 0);

  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number): number => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!];
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i]! + w[i]!) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0]! + a) >>> 0;
    h[1] = (h[1]! + b) >>> 0;
    h[2] = (h[2]! + c) >>> 0;
    h[3] = (h[3]! + d) >>> 0;
    h[4] = (h[4]! + e) >>> 0;
    h[5] = (h[5]! + f) >>> 0;
    h[6] = (h[6]! + g) >>> 0;
    h[7] = (h[7]! + hh) >>> 0;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
}
