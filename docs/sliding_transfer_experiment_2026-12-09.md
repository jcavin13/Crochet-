# Sliding feet and yarn transfer in the blocked view: an experiment (2026-12-09)

RESULTS_PLACEHOLDER

## 2. Method

Code: `lab/src/crolab/slide_transfer.py` (model), `slide_transfer_corpus.py` (runner),
`slide_transfer_report.py` (tables and figures), tests in `lab/tests/test_slide_transfer.py`.
Nothing in `blocking.py`, `network.py`, `sim.py` or `embedding.py` changed. As in the inside-out
experiment, `blocking.block_flat` runs line for line; only its in-plane solver (`solve_pinned`) is
replaced for the length of one call and, for idea 1, the network and its reference embedding are
extended by foot points. Pins, the natural size, the s search, the per-round strains, the wave rule and
the thresholds (t1 = 0.10, t2 = 0.20, compression tol 0.10, from `spec/sim_config.json`) are the
existing ones. Nothing was fitted to the corpus or to the count rule.

### Idea 1: sliding feet

A stitch worked into a chain space or a chain ring (`in next sp`, `in ring`; not a magic ring, not
`in 3rd ch`) is attached in Level 0 to one chain particle chosen by its place among the space's
members. Here every spring from that stitch into the space (its wale, its fan shears, the wale bend of
a stitch worked on it) ends on a **foot point** φ(u), a point on the space's centre line at a free
coordinate u:

* the centre line is the uniform Catmull-Rom curve through the space's control particles (C¹, and it
  passes through every control particle at integer u). Chain space: the stitch the chains leave from,
  the chains, the stitch they end on; u ∈ [first chain − ½, last chain + ½] (a foot cannot sit on a
  post). Ring: its chains, closed, u periodic. One unit of u is `seg` mm (the mean rest length of the
  control segments).
* φ(u) = Σ_j w_j(u) x_j, so dE/du = Σ_j w_j'(u) x_j · ∂E/∂φ and ∂E/∂x_j = w_j(u) ∂E/∂φ (analytic,
  checked against finite differences).
* At u = u₀ (the chain Level 0 attaches it to) φ is exactly that chain particle, so the extended model
  with u frozen **is** Level 0 (tested on five pieces: identical verdict and pins, needed equal to
  1e-6).
* **Order and spacing.** Feet on one space keep their reference order and stay at least d_min apart:
  E_order = ½ k Σ (seg · max(0, d_min − (u_{b} − u_{a})))², k = k_course · order_stiffness / w_ch (the
  bar-contact constant of physics.md §7.3). d_min = w_ch / seg: a foot is a loop pulled up round the
  chain, about one chain width along it (w_ch is the chain's width parameter, `params.width("ch")`, the
same one Level 0 uses for bar contact; not fitted), capped at
  room/(m−1) (chain space) or room/m (ring) when m feet do not fit (a crowded fan).
* Stitches worked into a stitch stay fixed.

### Idea 2: yarn transfer

Each node i in a transfer group carries yarn ℓ_i = ℓ_i⁰ + s_in − s_out, s the yarn moved across a
boundary between consecutive nodes in yarn order, ℓ_i⁰ from the yarn model
(`crolab.yarn.node_length_mm`). A group is a maximal run of nodes joined by active boundaries, and

  Σ_{i∈g} ℓ_i = Σ_{i∈g} ℓ_i⁰ exactly (checked to 1e-9 mm in every run).

The variables are y_i = ℓ_i − ℓ_i⁰ (the s on each boundary is then a running sum, reported as the
"flux"). Active boundaries:

* **all**: every boundary between consecutive included nodes of one colour;
* **chains**: only boundaries with a chain (a non-counting `ch`) on at least one side. A solid stitch
  between two solid stitches locks by friction (the review's argument); yarn can be drawn out of or into
  a chain.

A node's yarn scales the rest lengths of its springs: λ_i = ℓ_i/ℓ_i⁰ and L′ = L⁰ (1 + Σ_v m_v (λ_v − 1)),
course springs and course bends split by node width (end nodes half), wale, shear and wale-bend springs
by the node on the outer end. Stiffness k (EA) is kept. **Resistance** — a modelling choice with no
measured input, so it is swept:

* **bounds** |y_i| ≤ β ℓ_i⁰, β = 0.05, 0.10, 0.20 (variants xb05, xb10, xb20; suffix a = all,
  c = chains). Zero cost inside the box.
* **penalty** E_t = ½ Σ κ_i y_i² / ℓ_i⁰, κ_i = f · k_course · stiffness_i, f = 1 (moving yarn costs
  as much as stretching the stitch's own yarn by the same length) or 0.1 (variants xq1, xq01), with a
  safety bound β = 0.5.

Conservation is held by an augmented Lagrangian (multiplier μ_g per group, ρ = k_course/mean ℓ⁰,
at most 40 multiplier updates, stopping when ρ|c_g| ≤ gtol); the remaining error (≤ 1e-6 mm) is removed
by an exact shift inside the box before the state is read.

The verdict reads strains against the **new** rest lengths (the model's own claim: yarn has moved, the
fabric is at rest). Every run also reports the shown state against the **original** rest lengths
("geometric" strain), to show how much of a verdict rests on moved yarn.

### Convergence

Each solve is L-BFGS-B on (free positions, u, y) with block_flat's gtol 1e-5. A solve counts as
converged when its physical projected gradient — forces on free particles; dE/du / seg along the
chain, projected at u's bounds; the KKT residual (∂E/∂y_i + μ_g) projected at y's bounds (a variable
within 1e-4 mm of its bound counts as at it) — is at most 10 · gtol, the loose test Level 0 already
accepts. It is reported relative to the physical force scale f_taut = k_course · stiffness(ch) ·
taut_strain = 0.007 (the pin pull that defines the natural size). A failed solve is retried as in
`insideout._solve` (without the fan-order term, then with it), then restarted from its best state up to
twice. A run counts as converged only if **every** solve of its block_flat call converged; headline
tables use only pairs where both runs converged.

### Controls

block_flat warm-starts each s of its search from the previous solution. Every solve here starts
**cold** (reference embedding scaled to s, u = u₀, y = 0). The control `cold` is the same code with both
ideas off, so every difference reported below is variant against cold, the same start. Level 0's own
(warm) verdict is reported beside it; where the two differ that is start noise, not either idea.

### Runs

Variants: `slide` (idea 1); xb05a/xb10a/xb20a, xb05c/xb10c/xb20c, xq1a/xq01a/xq1c/xq01c (idea 2);
`both10a`, `both10c` (both). Pieces: the seven lab fixtures and the 88-piece corpus (compiled
from the chart sources as in the inside-out experiment), smallest Level 0 cost first, four processes,
a wall-clock deadline. Tier A (cold, slide, xb10a, xb10c, xq01c, both10c) ran first on fixtures and focus
pieces, then on the rest; sensitivity (three seeds) and the remaining sweep (tier B) ran on pieces whose
Level 0 call takes at most 15 s.
