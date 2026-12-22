# Internal audit, 2026-12-22

Six auditors worked separately on commit 1ba87e9 with the questions of `../AUDIT3_BRIEF.md`. They are
the same kind of model that wrote most of the app, so an outside audit is still worth having. Nothing
here was compared with real crochet. The scripts the reports name were not kept in the repository.

| Report | Area |
|---|---|
| `A_physics.md` | blocked view, 3D simulation, swatches |
| `B_flatness.md` | flatness rule v0.4.4 |
| `C_notation.md` | patterns that compile to the wrong stitches |
| `D_generators_pixel.md` | generators and pixel designer |
| `E_charts_app.md` | charts and the running app |
| `F_tests_history.md` | tests, earlier findings |

The lead reproduced these before acting: A1 (shells), A-S1 and A-S2; B1, B3, B5; C1 to C5, C7 to C9; D1,
D2. F3 (saved yarns) was rerun after decision 100 and no longer happens. For report E the cause of C4 was read in the code; the others are the auditor's own runs. What was done about each finding
is in `../../issues.md`, section "Internal audit 2026-12-22".
