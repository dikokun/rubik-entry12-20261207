import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const FACE_OF = new Int8Array(18);
for (let m = 0; m < 18; m++) FACE_OF[m] = (m / 3) | 0;
const MOVE_NAMES = ['U', 'U2', "U'", 'R', 'R2', "R'", 'F', 'F2', "F'", 'D', 'D2', "D'", 'L', 'L2', "L'", 'B', 'B2', "B'"];
const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 7, 4, 13, 16]; // U,U2,U', D,D2,D', F2, R2, L2, B2
const SLICE_GOAL = 494; // getSlice(solvedCubie()) under the colex ranking

// Cubie representation: {cp, co, ep, eo} as Uint8Array
// Corner indices: 0=URF,1=UFL,2=ULB,3=UBR,4=DFR,5=DLF,6=DBL,7=DRB
// Edge indices:   0=UR,1=UF,2=UL,3=UB,4=DR,5=DF,6=DL,7=DB,8=FR,9=FL,10=BL,11=BR

// Basic quarter-turn moves (clockwise) as cubie cubes
const basicMoves = [
    // U
    { cp: Uint8Array.from([3,0,1,2,4,5,6,7]), co: Uint8Array.from([0,0,0,0,0,0,0,0]),
      ep: Uint8Array.from([3,0,1,2,4,5,6,7,8,9,10,11]), eo: Uint8Array.from([0,0,0,0,0,0,0,0,0,0,0,0]) },
    // R
    { cp: Uint8Array.from([4,1,2,0,7,5,6,3]), co: Uint8Array.from([2,0,0,1,1,0,0,2]),
      ep: Uint8Array.from([8,1,2,3,11,5,6,7,4,9,10,0]), eo: Uint8Array.from([0,0,0,0,0,0,0,0,0,0,0,0]) },
    // F
    { cp: Uint8Array.from([1,5,2,3,0,4,6,7]), co: Uint8Array.from([1,2,0,0,2,1,0,0]),
      ep: Uint8Array.from([0,9,2,3,4,8,6,7,1,5,10,11]), eo: Uint8Array.from([0,1,0,0,0,1,0,0,1,1,0,0]) },
    // D
    { cp: Uint8Array.from([0,1,2,3,5,6,7,4]), co: Uint8Array.from([0,0,0,0,0,0,0,0]),
      ep: Uint8Array.from([0,1,2,3,5,6,7,4,8,9,10,11]), eo: Uint8Array.from([0,0,0,0,0,0,0,0,0,0,0,0]) },
    // L
    { cp: Uint8Array.from([0,2,6,3,4,1,5,7]), co: Uint8Array.from([0,1,2,0,0,2,1,0]),
      ep: Uint8Array.from([0,1,10,3,4,5,9,7,8,2,6,11]), eo: Uint8Array.from([0,0,0,0,0,0,0,0,0,0,0,0]) },
    // B
    { cp: Uint8Array.from([0,1,3,7,4,5,2,6]), co: Uint8Array.from([0,0,1,2,0,0,2,1]),
      ep: Uint8Array.from([0,1,2,11,4,5,6,10,8,9,3,7]), eo: Uint8Array.from([0,0,0,1,0,0,0,1,0,0,1,1]) }
];

// Derive all 18 move cubies
const MOVES = new Array(18);
for (let f = 0; f < 6; f++) {
    const base = basicMoves[f];
    MOVES[f*3] = base; // quarter
    MOVES[f*3+1] = cubieMul(base, base); // half
    MOVES[f*3+2] = cubieMul(MOVES[f*3+1], base); // counter = half * quarter
}

// --- Cubie operations ---
function solvedCubie() {
    return {
        cp: Uint8Array.from([0,1,2,3,4,5,6,7]),
        co: Uint8Array.from([0,0,0,0,0,0,0,0]),
        ep: Uint8Array.from([0,1,2,3,4,5,6,7,8,9,10,11]),
        eo: Uint8Array.from([0,0,0,0,0,0,0,0,0,0,0,0])
    };
}

function cubieMul(a, b) {
    // result = a * b (apply b then a)
    const cp = new Uint8Array(8), co = new Uint8Array(8);
    const ep = new Uint8Array(12), eo = new Uint8Array(12);
    for (let i = 0; i < 8; i++) {
        cp[i] = a.cp[b.cp[i]];
        co[i] = (a.co[b.cp[i]] + b.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
        ep[i] = a.ep[b.ep[i]];
        eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2;
    }
    return { cp, co, ep, eo };
}

function cubieInv(c) {
    const cp = new Uint8Array(8), co = new Uint8Array(8);
    const ep = new Uint8Array(12), eo = new Uint8Array(12);
    for (let i = 0; i < 8; i++) {
        cp[c.cp[i]] = i;
        co[i] = (3 - c.co[cp[i]]) % 3;
    }
    for (let i = 0; i < 12; i++) {
        ep[c.ep[i]] = i;
        eo[i] = (2 - c.eo[ep[i]]) % 2;
    }
    return { cp, co, ep, eo };
}

function cubieEq(a, b) {
    for (let i = 0; i < 8; i++) if (a.cp[i] !== b.cp[i] || a.co[i] !== b.co[i]) return false;
    for (let i = 0; i < 12; i++) if (a.ep[i] !== b.ep[i] || a.eo[i] !== b.eo[i]) return false;
    return true;
}

function applyMoveToCubie(cubie, moveIdx) {
    return cubieMul(cubie, MOVES[moveIdx]);
}

function applyMovesToCubie(cubie, moveArray) {
    let c = cubie;
    for (const m of moveArray) c = applyMoveToCubie(c, m);
    return c;
}

// --- Facelet to Cubie ---
// Corner facelet indices (Kociemba order: U,R,F,D,L,B faces, 9 stickers each)
const cornerFacelets = [
    [8, 9, 20],   // URF
    [6, 18, 38],  // UFL
    [0, 36, 47],  // ULB
    [2, 45, 11],  // UBR
    [29, 26, 15], // DFR
    [27, 44, 24], // DLF
    [33, 53, 42], // DBL
    [35, 17, 51]  // DRB
];
const edgeFacelets = [
    [5, 10],   // UR
    [7, 19],   // UF
    [3, 37],   // UL
    [1, 46],   // UB
    [32, 16],  // DR
    [28, 25],  // DF
    [30, 43],  // DL
    [34, 52],  // DB
    [23, 12],  // FR
    [21, 41],  // FL
    [50, 39],  // BL
    [48, 14]   // BR
];

const SOLVED_STR = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
function faceletToCubie(str) {
    if (str.length !== 54) return null;
    const cp = new Uint8Array(8), co = new Uint8Array(8);
    const ep = new Uint8Array(12), eo = new Uint8Array(12);
    // Corners: cubie j is identified by the colors on its home facelets in the solved cube
    for (let i = 0; i < 8; i++) {
        const f = cornerFacelets[i];
        let found = false;
        for (let o = 0; o < 3 && !found; o++) {
            const c1 = str[f[o]];
            const c2 = str[f[(o + 1) % 3]];
            const c3 = str[f[(o + 2) % 3]];
            for (let j = 0; j < 8; j++) {
                const cf = cornerFacelets[j];
                if (SOLVED_STR[cf[0]] === c1 && SOLVED_STR[cf[1]] === c2 && SOLVED_STR[cf[2]] === c3) {
                    cp[i] = j;
                    co[i] = o;
                    found = true;
                    break;
                }
            }
        }
        if (!found) return null;
    }
    // Edges
    for (let i = 0; i < 12; i++) {
        const f = edgeFacelets[i];
        let found = false;
        for (let o = 0; o < 2 && !found; o++) {
            const c1 = str[f[o]];
            const c2 = str[f[(o + 1) % 2]];
            for (let j = 0; j < 12; j++) {
                const ef = edgeFacelets[j];
                if (SOLVED_STR[ef[0]] === c1 && SOLVED_STR[ef[1]] === c2) {
                    ep[i] = j;
                    eo[i] = o;
                    found = true;
                    break;
                }
            }
        }
        if (!found) return null;
    }
    return { cp, co, ep, eo };
}

// --- Coordinate functions ---
// Twist: 0..2186 (3^7)
function getTwist(c) {
    let twist = 0;
    for (let i = 0; i < 7; i++) twist = twist * 3 + c.co[i];
    return twist;
}

// Flip: 0..2047 (2^11)
function getFlip(c) {
    let flip = 0;
    for (let i = 0; i < 11; i++) flip = (flip << 1) | c.eo[i];
    return flip;
}

// Slice: combination index of slice edges (FR,FL,BL,BR = 8,9,10,11) among 12 positions
function getSlice(c) {
    // Colex rank of the 4 positions holding slice edges (ep >= 8): sum of C(p_k, k).
    // Bijective onto 0..494. Solved cube (positions 8,9,10,11) gives 494.
    let slice = 0, k = 0;
    for (let i = 0; i < 12; i++) {
        if (c.ep[i] >= 8) {
            k++;
            let comb = 1;
            for (let j = 1; j <= k; j++) comb = comb * (i - k + j) / j;
            slice += comb;
        }
    }
    return slice;
}

// Corner permutation index (0..40319) factorial number system
function getCornPerm(c) {
    let idx = 0;
    const used = new Uint8Array(8);
    for (let i = 0; i < 8; i++) {
        let cnt = 0;
        for (let j = 0; j < c.cp[i]; j++) if (!used[j]) cnt++;
        used[c.cp[i]] = 1;
        let fact = 1;
        for (let k = 2; k <= 7 - i; k++) fact *= k;
        idx += cnt * fact;
    }
    return idx;
}

// Edge permutation for phase 2: only the 8 non-slice edges (ep value < 8)
function getEdgePerm(c) {
    const list = [];
    for (let i = 0; i < 12; i++) if (c.ep[i] < 8) list.push(c.ep[i]);
    let idx = 0;
    const used = new Uint8Array(8);
    for (let i = 0; i < 8; i++) {
        let cnt = 0;
        for (let j = 0; j < list[i]; j++) if (!used[j]) cnt++;
        used[list[i]] = 1;
        let fact = 1;
        for (let k = 2; k <= 7 - i; k++) fact *= k;
        idx += cnt * fact;
    }
    return idx;
}

// Slice2: permutation of the 4 slice edges in their 4 positions (0..23)
function getSlice2(c) {
    const perm = [c.ep[8]-8, c.ep[9]-8, c.ep[10]-8, c.ep[11]-8];
    let idx = 0;
    const used = new Uint8Array(4);
    for (let i = 0; i < 4; i++) {
        let cnt = 0;
        for (let j = 0; j < perm[i]; j++) if (!used[j]) cnt++;
        used[perm[i]] = 1;
        let fact = 1;
        for (let k = 2; k <= 3 - i; k++) fact *= k;
        idx += cnt * fact;
    }
    return idx;
}

// --- Move Tables ---
const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_CORN_PERM = 40320, N_EDGE_PERM = 40320, N_SLICE2 = 24;
let twistMove, flipMove, sliceMove, cornPermMove, edgePermMove, slice2Move;
let pruneFlipSlice, pruneTwistSlice, pruneCornSlice, pruneEdgeSlice, pruneTwistFlip;
let tablesInitialized = false;

// Representative cubie builders
function twistToCubie(twist) {
    const c = solvedCubie();
    for (let i = 6; i >= 0; i--) {
        c.co[i] = twist % 3;
        twist = Math.floor(twist / 3);
    }
    let sum = 0;
    for (let i = 0; i < 7; i++) sum += c.co[i];
    c.co[7] = (3 - sum % 3) % 3;
    return c;
}

function flipToCubie(flip) {
    const c = solvedCubie();
    for (let i = 10; i >= 0; i--) {
        c.eo[i] = flip & 1;
        flip >>= 1;
    }
    let sum = 0;
    for (let i = 0; i < 11; i++) sum += c.eo[i];
    c.eo[11] = sum % 2;
    return c;
}

function sliceToCubie(slice) {
    // Colex unrank: positions q1<q2<q3<q4 with slice = C(q1,1)+C(q2,2)+C(q3,3)+C(q4,4)
    const c = solvedCubie();
    const binom = (n, k) => {
        if (k < 0 || n < k) return 0;
        let r = 1;
        for (let j = 1; j <= k; j++) r = r * (n - k + j) / j;
        return r;
    };
    const pos = [];
    let hi = 11;
    for (let k = 4; k >= 1; k--) {
        let q = hi;
        while (binom(q, k) > slice) q--;
        slice -= binom(q, k);
        pos.push(q);
        hi = q - 1;
    }
    pos.reverse();
    const inSlice = new Set(pos);
    let sIdx = 0, nIdx = 0;
    for (let i = 0; i < 12; i++) {
        c.ep[i] = inSlice.has(i) ? 8 + (sIdx++) : (nIdx++);
    }
    return c;
}

function cornPermToCubie(idx) {
    const c = solvedCubie();
    const available = [0,1,2,3,4,5,6,7];
    for (let i = 0; i < 8; i++) {
        let fact = 1;
        for (let k = 2; k <= 7 - i; k++) fact *= k;
        const cnt = Math.floor(idx / fact);
        idx %= fact;
        c.cp[i] = available.splice(cnt, 1)[0];
    }
    return c;
}

function edgePermToCubie(idx) {
    const c = solvedCubie();
    const available = [0,1,2,3,4,5,6,7];
    for (let i = 0; i < 8; i++) {
        let fact = 1;
        for (let k = 2; k <= 7 - i; k++) fact *= k;
        const cnt = Math.floor(idx / fact);
        idx %= fact;
        c.ep[i] = available.splice(cnt, 1)[0];
    }
    return c;
}

function slice2ToCubie(idx) {
    const c = solvedCubie();
    const available = [8,9,10,11];
    for (let i = 0; i < 4; i++) {
        let fact = 1;
        for (let k = 2; k <= 3 - i; k++) fact *= k;
        const cnt = Math.floor(idx / fact);
        idx %= fact;
        c.ep[8+i] = available.splice(cnt, 1)[0];
    }
    return c;
}

// Build move tables
function buildMoveTables() {
    twistMove = new Uint16Array(N_TWIST * 18);
    for (let i = 0; i < N_TWIST; i++) {
        const c = twistToCubie(i);
        for (let m = 0; m < 18; m++) twistMove[i*18 + m] = getTwist(applyMoveToCubie(c, m));
    }

    flipMove = new Uint16Array(N_FLIP * 18);
    for (let i = 0; i < N_FLIP; i++) {
        const c = flipToCubie(i);
        for (let m = 0; m < 18; m++) flipMove[i*18 + m] = getFlip(applyMoveToCubie(c, m));
    }

    sliceMove = new Uint16Array(N_SLICE * 18);
    for (let i = 0; i < N_SLICE; i++) {
        const c = sliceToCubie(i);
        for (let m = 0; m < 18; m++) sliceMove[i*18 + m] = getSlice(applyMoveToCubie(c, m));
    }

    cornPermMove = new Uint16Array(N_CORN_PERM * 10);
    for (let i = 0; i < N_CORN_PERM; i++) {
        const c = cornPermToCubie(i);
        for (let mi = 0; mi < 10; mi++) {
            cornPermMove[i*10 + mi] = getCornPerm(applyMoveToCubie(c, PHASE2_MOVES[mi]));
        }
    }

    edgePermMove = new Uint16Array(N_EDGE_PERM * 10);
    for (let i = 0; i < N_EDGE_PERM; i++) {
        const c = edgePermToCubie(i);
        for (let mi = 0; mi < 10; mi++) {
            edgePermMove[i*10 + mi] = getEdgePerm(applyMoveToCubie(c, PHASE2_MOVES[mi]));
        }
    }

    slice2Move = new Uint8Array(N_SLICE2 * 10);
    for (let i = 0; i < N_SLICE2; i++) {
        const c = slice2ToCubie(i);
        for (let mi = 0; mi < 10; mi++) {
            slice2Move[i*10 + mi] = getSlice2(applyMoveToCubie(c, PHASE2_MOVES[mi]));
        }
    }
}

// Pruning tables via BFS
function bfsPrune(sizeA, sizeB, moveTableA, moveTableB, moves, moveCount, root) {
    const total = sizeA * sizeB;
    const prune = new Uint8Array(total);
    prune.fill(0xFF);
    const queue = new Uint32Array(total);
    let head = 0, tail = 0;
    prune[root] = 0;
    queue[tail++] = root;
    while (head < tail) {
        const state = queue[head++];
        const a = Math.floor(state / sizeB);
        const b = state % sizeB;
        const d = prune[state] + 1;
        for (let mi = 0; mi < moveCount; mi++) {
            const m = moves[mi];
            const na = moveTableA[a * 18 + m];
            const nb = moveTableB[b * 18 + m];
            const nstate = na * sizeB + nb;
            if (prune[nstate] === 0xFF) {
                prune[nstate] = d;
                queue[tail++] = nstate;
            }
        }
    }
    return prune;
}

function bfsPrunePhase2(sizeA, sizeB, moveTableA, moveTableB) {
    const total = sizeA * sizeB;
    const prune = new Uint8Array(total);
    prune.fill(0xFF);
    const queue = new Uint32Array(total);
    let head = 0, tail = 0;
    prune[0] = 0;
    queue[tail++] = 0;
    while (head < tail) {
        const state = queue[head++];
        const a = Math.floor(state / sizeB);
        const b = state % sizeB;
        const d = prune[state] + 1;
        for (let mi = 0; mi < 10; mi++) {
            const na = moveTableA[a * 10 + mi];
            const nb = moveTableB[b * 10 + mi];
            const nstate = na * sizeB + nb;
            if (prune[nstate] === 0xFF) {
                prune[nstate] = d;
                queue[tail++] = nstate;
            }
        }
    }
    return prune;
}

function buildPruneTables() {
    const allMoves = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17];
    pruneCornSlice = bfsPrunePhase2(N_CORN_PERM, N_SLICE2, cornPermMove, slice2Move);
    pruneEdgeSlice = bfsPrunePhase2(N_EDGE_PERM, N_SLICE2, edgePermMove, slice2Move);
}

function initTables() {
    if (tablesInitialized) return;
    buildMoveTables();
    buildPruneTables();
    tablesInitialized = true;
}
// Whole-cube rotations as facelet-string permutations + move remapping.
// A rotation R moves each sticker position p to R(p). Solving the rotated cube
// and mapping every move's face by R^-1 gives a solution of the original cube.

// facelet index -> [x, y, z, nx, ny, nz]: point on the surface + outward normal.
// Face order U,R,F,D,L,B, 9 facelets each, row by row as seen from outside.
function faceletCoords() {
  const out = [];
  for (let face = 0; face < 6; face++) {
    for (let i = 0; i < 9; i++) {
      const r = (i / 3) | 0, c = i % 3;
      let p, n;
      switch (face) {
        case 0: p = [c - 1, 1, r - 1]; n = [0, 1, 0]; break;        // U: F at bottom (r=2 -> z=+1)
        case 1: p = [1, 1 - r, 1 - c]; n = [1, 0, 0]; break;        // R: left edge borders F (c=0 -> z=+1)
        case 2: p = [c - 1, 1 - r, 1]; n = [0, 0, 1]; break;        // F
        case 3: p = [c - 1, -1, 1 - r]; n = [0, -1, 0]; break;      // D: F at top (r=0 -> z=+1)
        case 4: p = [-1, 1 - r, c - 1]; n = [-1, 0, 0]; break;      // L: right edge borders F (c=2 -> z=+1)
        default: p = [1 - c, 1 - r, -1]; n = [0, 0, -1]; break;     // B: left edge (from behind) borders R
      }
      out.push([...p, ...n]);
    }
  }
  return out;
}

const COORDS = faceletCoords();
const KEY2IDX = new Map();
COORDS.forEach((v, i) => KEY2IDX.set(v.join(','), i));

// Build the string permutation for a rotation matrix rot([x,y,z]) -> [x',y',z'].
// perm[newIdx] = oldIdx (the sticker at oldIdx moves to newIdx).
function buildPerm(rot) {
  const perm = new Int8Array(54);
  for (let i = 0; i < 54; i++) {
    const [x, y, z, nx, ny, nz] = COORDS[i];
    const p = rot([x, y, z]), n = rot([nx, ny, nz]);
    perm[KEY2IDX.get([...p, ...n].join(','))] = i;
  }
  return perm;
}

function rotateStr(str, perm) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[i] = str[perm[i]];
  return out.join('');
}

// Rotate, then rename colors so the centers are home again. A bare rotation
// moves the centers, which the fixed-center cubie model reads as an illegal
// parity state; renaming the color scheme makes it the same physical cube
// described in the rotated frame. Moves map back via the rotation's faceAfter.
const CENTER_IDX = [4, 13, 22, 31, 40, 49];
const FACE_LETTERS = 'URFDLB';
function rotateNormalized(str, perm) {
  const rs = rotateStr(str, perm);
  const map = {};
  for (let f = 0; f < 6; f++) map[rs[CENTER_IDX[f]]] = FACE_LETTERS[f];
  return rs.split('').map(ch => map[ch]).join('');
}

// Face remap for moves: faceAfter[oldFace] = face whose normal is rot(normal(oldFace)).
function buildFaceAfter(rot) {
  const normals = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
  const after = new Int8Array(6);
  for (let f = 0; f < 6; f++) {
    const n = rot(normals[f]);
    after[f] = normals.findIndex(v => v[0] === n[0] && v[1] === n[1] && v[2] === n[2]);
  }
  return after;
}

// The two extra slice axes: rotate F to U (about X), rotate R to U (about Z).
const ROT_X = ([x, y, z]) => [x, z, -y];   // F normal (0,0,1) -> (0,1,0) = U
const ROT_Z = ([x, y, z]) => [-y, x, z];   // R normal (1,0,0) -> (0,1,0) = U

const AXIS_ATTACKS = [
  { perm: null, faceAfter: null }, // identity
  { perm: buildPerm(ROT_X), faceAfter: buildFaceAfter(ROT_X) },
  { perm: buildPerm(ROT_Z), faceAfter: buildFaceAfter(ROT_Z) },
];

// Spins about the U/D axis (change the phase-1 tree without changing the slice axis)
const ROT_Y1 = ([x, y, z]) => [z, y, -x];
const ROT_Y2 = ([x, y, z]) => [-x, y, -z];
const ROT_Y3 = ([x, y, z]) => [-z, y, x];
const SPIN_ATTACKS = [
  { perm: buildPerm(ROT_Y2), faceAfter: buildFaceAfter(ROT_Y2) },
  { perm: buildPerm(ROT_Y1), faceAfter: buildFaceAfter(ROT_Y1) },
  { perm: buildPerm(ROT_Y3), faceAfter: buildFaceAfter(ROT_Y3) },
];

// Map a solution found on the rotated cube back to the original cube:
// a move on face f' of the rotated cube turns the layer that rotation brought
// there, i.e. the original face f with faceAfter[f] = f'.
function unmapMoves(moves, faceAfter) {
  if (!faceAfter) return moves;
  const inv = new Int8Array(6);
  for (let f = 0; f < 6; f++) inv[faceAfter[f]] = f;
  return moves.map(m => inv[(m / 3) | 0] * 3 + (m % 3));
}

function simplifyMoves(moves) {
  const q = m => (m % 3 === 0 ? 1 : m % 3 === 1 ? 2 : 3);
  const arr = moves.slice();
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i + 1 < arr.length; i++) {
      const a = arr[i], b = arr[i + 1];
      if (FACE_OF[a] === FACE_OF[b]) {
        const s = (q(a) + q(b)) % 4;
        arr.splice(i, 2);
        if (s === 1) arr.splice(i, 0, FACE_OF[a] * 3);
        else if (s === 2) arr.splice(i, 0, FACE_OF[a] * 3 + 1);
        else if (s === 3) arr.splice(i, 0, FACE_OF[a] * 3 + 2);
        changed = true;
        break;
      }
    }
  }
  return arr;
}

function invertMoves(moves) {
  const out = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i], k = m % 3;
    out.push(m - k + (k === 0 ? 2 : k === 2 ? 0 : 1));
  }
  return out;
}


// ================= exact-guided engine (factor-16 symmetry class table) =================
const SIGMA = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 2, 1, 0, 5, 4, 3, 17, 16, 15, 11, 10, 9, 14, 13, 12, 8, 7, 6, 2, 1, 0, 14, 13, 12, 8, 7, 6, 11, 10, 9, 5, 4, 3, 17, 16, 15, 0, 1, 2, 12, 13, 14, 15, 16, 17, 9, 10, 11, 3, 4, 5, 6, 7, 8, 2, 1, 0, 8, 7, 6, 5, 4, 3, 11, 10, 9, 17, 16, 15, 14, 13, 12, 0, 1, 2, 6, 7, 8, 12, 13, 14, 9, 10, 11, 15, 16, 17, 3, 4, 5, 0, 1, 2, 15, 16, 17, 3, 4, 5, 9, 10, 11, 6, 7, 8, 12, 13, 14, 2, 1, 0, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 11, 10, 9, 5, 4, 3, 8, 7, 6, 2, 1, 0, 14, 13, 12, 17, 16, 15, 9, 10, 11, 3, 4, 5, 15, 16, 17, 0, 1, 2, 12, 13, 14, 6, 7, 8, 9, 10, 11, 12, 13, 14, 6, 7, 8, 0, 1, 2, 3, 4, 5, 15, 16, 17, 11, 10, 9, 14, 13, 12, 17, 16, 15, 2, 1, 0, 5, 4, 3, 8, 7, 6, 9, 10, 11, 6, 7, 8, 3, 4, 5, 0, 1, 2, 15, 16, 17, 12, 13, 14, 11, 10, 9, 8, 7, 6, 14, 13, 12, 2, 1, 0, 17, 16, 15, 5, 4, 3, 11, 10, 9, 17, 16, 15, 5, 4, 3, 2, 1, 0, 8, 7, 6, 14, 13, 12, 9, 10, 11, 15, 16, 17, 12, 13, 14, 0, 1, 2, 6, 7, 8, 3, 4, 5]);
const WASM_B64 = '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';
const DIST_OFF = 0, TRANSPS_OFF = 279000000, TRANSMASK_OFF = 289000000, TWTR_OFF = 294000000;
const TWMOVE_OFF = 296000000, SYMTW_OFF = 297000000, FLMOVE_OFF = 298000000, SLMOVE_OFF = 298200000;
const SIGMA_OFF = 298300000, SYMFS_OFF = 304000000;
const FSCLASS_OFF = 376000000, FSMASK_OFF = 381000000, FSSYM_OFF = 383500000;
const CPMOVE10_OFF = 385000000, EPMOVE10_OFF = 386000000, SL2MOVE_OFF = 387000000;
const PRUNECS_OFF = 387100000, PRUNEES_OFF = 388200000, MOVECUB_OFF = 389300000, CUBIE_OFF = 389301000;
const BESTP1_OFF = 389302128, BESTP2_OFF = 389302192;
const NTW = 2187, NFLSL = 2048 * 495;
let WE = null, WMEM = null;
let GLOBAL_NODES = 0;
const GLOBAL_CAP = 40000000;

async function engineInit() {
  initTables();
  const wasmBuf = Buffer.from(WASM_B64, 'base64');
  const { instance } = await WebAssembly.instantiate(wasmBuf, {});
  WE = instance.exports;
  WMEM = WE.memory.buffer;
  new Uint16Array(WMEM, TWMOVE_OFF, twistMove.length).set(twistMove);
  new Uint16Array(WMEM, FLMOVE_OFF, flipMove.length).set(flipMove);
  new Uint16Array(WMEM, SLMOVE_OFF, sliceMove.length).set(sliceMove);
  new Uint8Array(WMEM, SIGMA_OFF, SIGMA.length).set(SIGMA);
  WE.build_syms();
  const symTwist = [], symFlipSlice = [];
  for (let s = 0; s < 16; s++) symTwist.push(new Int16Array(WMEM, SYMTW_OFF + s * NTW * 2, NTW));
  for (let s = 0; s < 16; s++) symFlipSlice.push(new Int32Array(WMEM, SYMFS_OFF + s * NFLSL * 4, NFLSL));
  const fsClass = new Int32Array(NFLSL).fill(-1);
  const fsSym = new Uint8Array(NFLSL);
  const fsMask = new Uint16Array(NFLSL);
  const repOf = new Int32Array(70000);
  let nClass = 0;
  for (let x = 0; x < NFLSL; x++) {
    let best = x, bs = 0, mask = 0;
    for (let s = 0; s < 16; s++) { const y = symFlipSlice[s][x]; if (y < best) { best = y; bs = s; mask = 1 << s; } else if (y === best) { mask |= 1 << s; } }
    if (fsClass[best] === -1) { fsClass[best] = nClass; repOf[nClass] = best; nClass++; }
    fsClass[x] = fsClass[best];
    fsSym[x] = bs;
    fsMask[x] = mask;
  }
  const transPS = new Int32Array(nClass * 18);
  const transMask = new Uint16Array(nClass * 18);
  for (let c = 0; c < nClass; c++) {
    const rep = repOf[c], fl0 = (rep / 495) | 0, sl0 = rep % 495;
    for (let m = 0; m < 18; m++) {
      const x = flipMove[fl0 * 18 + m] * 495 + sliceMove[sl0 * 18 + m];
      const mask = fsMask[x];
      const untied = (mask & (mask - 1)) === 0 ? 4194304 : 0;
      transPS[c * 18 + m] = fsClass[x] * 32 + fsSym[x] + untied;
      transMask[c * 18 + m] = mask;
    }
  }
  const twistTrans = new Uint16Array(16 * NTW * 18);
  for (let s = 0; s < 16; s++) for (let tw = 0; tw < NTW; tw++) for (let m = 0; m < 18; m++) {
    twistTrans[(s * NTW + tw) * 18 + m] = symTwist[s][twistMove[tw * 18 + m]];
  }
  new Int32Array(WMEM, TRANSPS_OFF, transPS.length).set(transPS);
  new Uint16Array(WMEM, TRANSMASK_OFF, transMask.length).set(transMask);
  new Uint16Array(WMEM, TWTR_OFF, twistTrans.length).set(twistTrans);
  WE.set_nclass(nClass);
  const distView = new Uint8Array(WMEM, DIST_OFF, nClass * NTW);
  distView.fill(255);
  distView[fsClass[494] * NTW + 0] = 0;
  WE.bfs();
  // hunter tables
  new Int32Array(WMEM, FSCLASS_OFF, fsClass.length).set(fsClass);
  new Uint16Array(WMEM, FSMASK_OFF, fsMask.length).set(fsMask);
  new Uint8Array(WMEM, FSSYM_OFF, fsSym.length).set(fsSym);
  new Uint16Array(WMEM, CPMOVE10_OFF, cornPermMove.length).set(cornPermMove);
  new Uint16Array(WMEM, EPMOVE10_OFF, edgePermMove.length).set(edgePermMove);
  new Uint8Array(WMEM, SL2MOVE_OFF, slice2Move.length).set(slice2Move);
  new Uint8Array(WMEM, PRUNECS_OFF, pruneCornSlice.length).set(pruneCornSlice);
  new Uint8Array(WMEM, PRUNEES_OFF, pruneEdgeSlice.length).set(pruneEdgeSlice);
  const mc = new Uint8Array(WMEM, MOVECUB_OFF, 18 * 40);
  for (let m = 0; m < 18; m++) {
    const c = applyMoveToCubie(solvedCubie(), m);
    mc.set(c.cp, m * 40); mc.set(c.co, m * 40 + 8); mc.set(c.ep, m * 40 + 16); mc.set(c.eo, m * 40 + 28);
  }
}

// Run the exact hunt on one cubie. Returns a verified simplified move array
// (in that cubie's frame) or null. seed = incumbent length to beat (25 = none).
function huntCubie(cubie, budgetNodes, seed) {
  if (budgetNodes <= 0) return null;
  const tw = getTwist(cubie), fl = getFlip(cubie), sl = getSlice(cubie);
  const cb = new Uint8Array(WMEM, CUBIE_OFF, 40);
  cb.set(cubie.cp, 0); cb.set(cubie.co, 8); cb.set(cubie.ep, 16); cb.set(cubie.eo, 28);
  const best = WE.hunt(tw, fl, sl, budgetNodes, seed);
  GLOBAL_NODES += WE.get_nodes();
  if (best < 0) return null;
  const d1 = WE.get_best_d1(), d2 = WE.get_best_d2();
  const p1 = Array.from(new Uint8Array(WMEM, BESTP1_OFF, d1));
  const p2 = Array.from(new Uint8Array(WMEM, BESTP2_OFF, d2));
  const cand = simplifyMoves(p1.concat(p2));
  if (!cubieEq(applyMovesToCubie(cubie, cand), solvedCubie())) return null;
  return cand;
}

// Phase A: guaranteed floor for one cube (identity first, escalations if empty).
function floorCube(st) {
  const remaining = () => GLOBAL_CAP - GLOBAL_NODES;
  let sol = huntCubie(st.orig, Math.min(1500000, remaining()), 25);
  st.consider(sol);
  if (!st.best && remaining() > 0) { sol = huntCubie(st.orig, Math.min(3400000, remaining()), 25); st.consider(sol); }
  if (!st.best && remaining() > 0) {
    const atk = AXIS_ATTACKS[1];
    const c = faceletToCubie(rotateNormalized(st.str, atk.perm));
    if (c) { sol = huntCubie(c, Math.min(2000000, remaining()), 25); if (sol) st.consider(unmapMoves(sol, atk.faceAfter)); }
  }
  if (!st.best && remaining() > 0) {
    const atk = AXIS_ATTACKS[2];
    const c = faceletToCubie(rotateNormalized(st.str, atk.perm));
    if (c) { sol = huntCubie(c, Math.min(2000000, remaining()), 25); if (sol) st.consider(unmapMoves(sol, atk.faceAfter)); }
  }
}
// Phase B/C: seeded improvement hunts for one cube.
function improveCube(st) {
  const remaining = () => GLOBAL_CAP - GLOBAL_NODES;
  if (st.best && st.best.length >= 20 && remaining() > 0) {
    const atk = AXIS_ATTACKS[2];
    const c = faceletToCubie(rotateNormalized(st.str, atk.perm));
    if (c) { const sol = huntCubie(c, Math.min(4500000, remaining()), st.best.length); if (sol) st.consider(unmapMoves(sol, atk.faceAfter)); }
  }
  if (st.best && st.best.length >= 20 && remaining() > 0) {
    const sol = huntCubie(st.orig, Math.min(2000000, remaining()), st.best.length);
    st.consider(sol);
  }
}

await engineInit();
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const states = [];
for (const id of readdirSync(I).sort()) {
  const str = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const orig = faceletToCubie(str);
  const st = { id, str, orig, best: null,
    consider(cand) {
      if (!cand || !this.orig) return;
      cand = simplifyMoves(cand);
      if (cubieEq(applyMovesToCubie(this.orig, cand), solvedCubie())) {
        if (!this.best || cand.length < this.best.length) this.best = cand;
      }
    } };
  states.push(st);
}
for (const st of states) if (st.orig) floorCube(st);
for (const st of states) if (st.orig) improveCube(st);
for (const st of states) {
  mkdirSync(join(O, st.id), { recursive: true });
  writeFileSync(join(O, st.id, 'solution.txt'), st.best ? st.best.map(m => MOVE_NAMES[m]).join(' ') + '\n' : '\n');
}
