"""Bending experiment (2026-12-08), step 0: compile every data/corpus/*.cro with the app's compiler
and record what the rest of the experiment needs, in a cache directory outside the repository.

The Python lab cannot compile `.cro` text; the app (TypeScript) can. This module writes a small
throw-away TypeScript script to the cache directory and runs it with the app's `tsx`
(`npx tsx`, working directory app/). Nothing in app/ is modified. Per pattern it writes

  <cache>/<name>.graph.json   the compiled pattern (spec/pattern.schema.json), what crolab.graph loads
  <cache>/<name>.ref.json     {"P": [x0, y0, x1, y1, ...]} the app's reference embedding (physics.md
                               section 7, `referenceEmbedding`), node + virtual particles, NaN -> null
and one <cache>/index.json: per pattern the count rule's final class (`analyzeFlatness(...).final`),
whether that round is flat only with loose loops, whether a round closes the shape, the nominal
excess e of the last classifiable round, and whether the reference embedding is usable.

  uv run python -m crolab.bendproto_export --out DIR [file.cro ...]
"""
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
APP = ROOT / "app"
CORPUS = ROOT / "data" / "corpus"

TS = r"""
import { readFileSync, writeFileSync } from 'node:fs';
import { compilePattern } from '__APP__/src/core/notation/index';
import { analyzeFlatness } from '__APP__/src/core/flatness/index';
import { buildNetwork, referenceUsable } from '__APP__/src/core/sim/index';
import { referenceEmbedding } from '__APP__/src/core/sim/embedding';
import { paramsFor, simConfig } from '__APP__/src/core/params/index';

const files: string[] = __FILES__;
const out = '__OUT__/';
const index: Record<string, unknown> = {};
for (const path of files) {
  const name = path.split('/').pop()!.replace(/\.cro$/, '');
  const c = compilePattern(readFileSync(path, 'utf8'));
  if (!c.pattern) { index[name] = { compiled: false }; continue; }
  const params = paramsFor(c.pattern);
  const flat = analyzeFlatness(c.pattern.graph, params);
  const real = flat.rounds.filter((r) => r.class !== 'n/a');
  const lastA = real[real.length - 1];
  writeFileSync(out + name + '.graph.json', JSON.stringify(c.pattern));
  const net = buildNetwork(c.pattern, params, simConfig);
  const usable = referenceUsable(net);
  let refOk = false;
  if (usable) {
    try {
      const emb = referenceEmbedding(net);
      writeFileSync(out + name + '.ref.json', JSON.stringify({ P: Array.from(emb.P, (v) => (Number.isFinite(v) ? v : null)) }));
      refOk = true;
    } catch (e) { refOk = false; }
  }
  index[name] = {
    compiled: true, analytic: flat.final, slackOnly: !!lastA?.slackOnly,
    closing: real.some((r) => r.closing), e: lastA?.e ?? 0, nodes: net.nNodes,
    nParticles: net.nParticles, reference: refOk,
  };
  process.stderr.write(name + ' ' + flat.final + '\n');
}
writeFileSync(out + 'index.json', JSON.stringify(index, null, 1));
"""


def export(out: Path, files: list[Path] | None = None) -> dict:
    """files: .cro files to compile (default every data/corpus/*.cro)."""
    out = out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    files = sorted(CORPUS.glob("*.cro")) if not files else [Path(f).resolve() for f in files]
    script = out / "bendproto_export.ts"
    script.write_text(TS.replace("__APP__", str(APP)).replace("__FILES__", json.dumps([str(f) for f in files]))
                      .replace("__OUT__", str(out)))
    subprocess.run(["npx", "tsx", str(script)], cwd=APP, check=True)
    return json.loads((out / "index.json").read_text())


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("files", nargs="*", type=Path, help=".cro files (default: every data/corpus/*.cro)")
    a = ap.parse_args()
    idx = export(a.out, a.files)
    print(f"{len(idx)} patterns -> {a.out}")


if __name__ == "__main__":
    main()
