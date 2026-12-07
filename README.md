# Rubik's Cube Solver — Exact Class-Table Two-Phase

[![make.fun bounty](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/dikokun/rubik-entry12-20261207/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/dikokun/rubik-entry12-20261207/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

A Rubik's Cube solver built for the
[make.fun rubiks-cube-solver-01 bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
(competition `rubiks-cube-solver-01-run-20261206`, prize pool $150, places paid to 50th).
One program, `main.ts` at the repository root, answers all 10 instances of a set
in a single Node 22 run inside the 60-second wall.

## How it works

Classic two-phase solving gives up solution quality because its phase-1
heuristic is only a pair of small pruning tables. This solver replaces the
heuristic with the **exact** phase-1 distance:

- The phase-1 coordinate (flip × slice) is quotiented by all 16 symmetries of
  the cube that preserve the phase-1 subgroup — 8 rotations and 8 reflections.
  The reflection action on the coordinates is derived geometrically through
  facelet permutations with center-color renormalization. The quotient has
  64,430 classes; crossed with the 2,187 twists it covers all 140,908,410
  phase-1 states exactly.
- At startup the program builds the symmetry tables and runs a breadth-first
  search over the quotient graph (an embedded WebAssembly kernel), producing
  the exact distance of every phase-1 state. A depth-first hunt then walks
  phase 1 guided by that exact distance and finishes each endpoint with a
  phase-2 IDA* search; every candidate is simplified and verified against the
  original cube before it is banked.
- Each cube is attacked on all three slice axes (the input orientation plus
  two whole-cube rotations), under a deterministic global node budget — the
  program never reads the clock, so two executions write byte-identical
  output: a guaranteed floor pass first, then seeded improvement hunts that
  only bank strictly shorter solutions.

On the kit's practice set the entry scores **757,645 of 1,000,000** with all
10 instances answered, in about 57 seconds of the 60-second wall.

## Run it

```
MAKEFUN_INPUT_DIR=<dir with i001..i010/cube.txt> MAKEFUN_OUTPUT_DIR=<out> node main.ts
```

No dependencies, no network, no installed packages: Node 22 built-ins and the
embedded WebAssembly kernel only.
