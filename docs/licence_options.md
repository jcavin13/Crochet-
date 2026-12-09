# Code licence options (to do: owner's decision, issue D1)

Status: **undecided.** The repository is public and has no LICENSE file. Legally that means
others may read the code but may not reuse, modify or redistribute it.

This covers the **code** only. The pattern data is separate and already settled: vintage
transcriptions are public-domain text, the project's own patterns are CC0 (`data/README.md`).

| Licence | What others may do | What they must do | Good if |
|---|---|---|---|
| **MIT** | Anything, including closed commercial products | Keep the copyright notice | You want maximum reuse and do not mind someone selling a copy |
| **Apache 2.0** | Same as MIT | Keep notices, state changes; includes an explicit patent grant | As MIT, with a little more legal protection |
| **MPL 2.0** | Use it inside anything, open or closed | Share changes made to *these files* | A middle ground: improvements to the core come back, but it can be built into other things |
| **GPL 3.0** | Use and modify | Anything distributed that is built on it must also be GPL | You want every derivative to stay open |
| **AGPL 3.0** | As GPL | As GPL, and it also applies to someone running it as a hosted website | You do not want a closed hosted clone of the app |
| **No licence** (today) | Read only | — | You are undecided, or may commercialise |

Things to know before choosing:

- You can loosen a licence later (AGPL → MIT is easy for a sole owner). Tightening is hard:
  copies already taken under MIT stay MIT.
- The app's dependencies (React, three.js, zustand and friends) are MIT-licensed, which is
  compatible with every option above.
- Some sources in the scratch library are Antique Pattern Library scans marked "free
  distribution only, not for sale". Nothing from them is in the repository. If transcriptions
  from them are ever added, that data would need its own non-commercial note regardless of
  the code licence.
- Whichever is chosen: add a `LICENSE` file at the repository root, a `license` field in
  `app/package.json`, and one line in the README.

Lead's suggestion: **MIT** if this is a hobby project you would be glad to see reused;
**AGPL 3.0** if a closed commercial clone of the hosted app would bother you.
