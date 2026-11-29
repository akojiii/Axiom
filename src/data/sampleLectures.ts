import type { SampleLectureDeck } from '../types/quiz.ts';

export const SAMPLE_LECTURE_DECKS: SampleLectureDeck[] = [
  {
    id: 'calc-integration-parts',
    title: 'Integration by Parts & Improper Integrals',
    subjectArea: 'Calculus II',
    courseLabel: 'MATH 102 · Lecture 7',
    excerpt: 'LIATE rule, tabular integration, and convergence tests for Type I improper integrals.',
    recommendedDifficulty: 'Exam Prep',
    fullNotes: `Calculus II — Lecture 7: Integration by Parts & Improper Integrals

1. Integration by Parts Formula
Derived from the product rule: d/dx[u(x)v(x)] = u'(x)v(x) + u(x)v'(x).
Integrating both sides yields:
∫ u dv = u·v - ∫ v du

Choosing u via the LIATE heuristic (priority order):
L — Logarithmic functions (ln x, log_b x)
I — Inverse trigonometric functions (arcsin x, arctan x)
A — Algebraic / polynomial functions (x^2, 3x + 1)
T — Trigonometric functions (sin x, cos x)
E — Exponential functions (e^x, 2^x)

Example: ∫ x e^(2x) dx
Let u = x (Algebraic), dv = e^(2x) dx (Exponential).
Then du = dx, v = (1/2) e^(2x).
Result: (1/2) x e^(2x) - (1/4) e^(2x) + C.

2. Tabular Integration
When u is a polynomial of degree n and dv is repeatedly integrable (e.g., e^(ax), sin(ax), cos(ax)), construct alternating signs (+, -, +, ...) with successive derivatives of u and antiderivatives of dv.

3. Improper Integrals (Type I: Infinite Intervals)
∫[a to ∞] f(x) dx = lim (t → ∞) ∫[a to t] f(x) dx.
- If the limit exists and is finite, the integral CONVERGES.
- Otherwise, it DIVERGES.

p-Integral Benchmark:
∫[1 to ∞] (1 / x^p) dx converges if and only if p > 1, and its value is 1 / (p - 1).
For p ≤ 1 (including the harmonic case p = 1, yielding ln t → ∞), the integral diverges.`,
  },
  {
    id: 'discrete-graph-dijkstra',
    title: 'Graph Theory, BFS & Dijkstra’s Algorithm',
    subjectArea: 'Discrete Mathematics',
    courseLabel: 'CS 120 · Module 5',
    excerpt: 'Handshaking lemma, bipartite graphs, shortest-path relaxation, and Big-O complexity.',
    recommendedDifficulty: 'Foundational',
    fullNotes: `Discrete Mathematics & Algorithms — Module 5: Graphs & Shortest Paths

1. Fundamental Graph Properties
A simple undirected graph G = (V, E) consists of vertex set V and edge set E.
- Handshaking Lemma: ∑ deg(v) for all v ∈ V equals 2|E|.
  Corollary: Every finite undirected graph has an even number of vertices of odd degree.
- A graph is bipartite if and only if it contains no odd-length cycles (equivalent to 2-colorability).
- For a connected planar graph without edge crossings: Euler's formula states |V| - |E| + |F| = 2.

2. Breadth-First Search (BFS)
- Explores vertices layer by layer using a FIFO queue.
- Time complexity using adjacency lists: O(|V| + |E|).
- Guarantees shortest path in unweighted graphs (minimum number of edges).

3. Dijkstra's Shortest-Path Algorithm
- Finds shortest paths from source s to all vertices in a weighted graph with NON-NEGATIVE edge weights (w(u, v) ≥ 0).
- Maintains priority queue Q of unvisited vertices keyed by tentative distance d[v].
- Edge Relaxation step:
  If d[u] + w(u, v) < d[v], update d[v] = d[u] + w(u, v).
- Using a binary min-heap: time complexity is O((|V| + |E|) log |V|).
- Limitation: Fails when negative-weight edges exist because a settled vertex could later receive a shorter path; use Bellman-Ford O(|V|·|E|) instead.`,
  },
  {
    id: 'thermo-first-second-law',
    title: 'First & Second Laws of Thermodynamics',
    subjectArea: 'Engineering Thermodynamics',
    courseLabel: 'ENGR 210 · Unit 4',
    excerpt: 'Closed-system energy balance, ideal gas work, entropy generation, and Carnot efficiency.',
    recommendedDifficulty: 'Challenge',
    fullNotes: `Engineering Thermodynamics — Unit 4: Energy Conservation & Carnot Cycles

1. First Law of Thermodynamics (Closed System)
ΔE = Q - W (using sign convention: Q > 0 heat added to system, W > 0 work done BY system).
For stationary systems (ΔKE = 0, ΔPE = 0): ΔU = Q - W.
For an ideal gas: ΔU = m · c_v · ΔT, and enthalpy ΔH = m · c_p · ΔT, where c_p - c_v = R.

Boundary Work (Quasi-equilibrium process):
- Isobaric (constant P): W_b = P (V_2 - V_1)
- Isochoric (constant V): W_b = 0
- Isothermal ideal gas (constant T): W_b = m R T ln(V_2 / V_1) = P_1 V_1 ln(V_2 / V_1)

2. Second Law & Heat Engines
Clausius & Kelvin-Planck statements restrict 100% conversion of heat into work in a cycle.
Thermal Efficiency of any heat engine:
η_th = W_net / Q_H = 1 - (Q_L / Q_H)

3. Carnot Cycle (Reversible Heat Engine)
Maximum possible efficiency operating between thermal reservoirs T_H and T_L (MUST use absolute Kelvin temperatures!):
η_max = η_Carnot = 1 - (T_L / T_H)

Clausius Inequality & Entropy:
∮ (δQ / T) ≤ 0, equality holds for internally reversible cycles.
Entropy change: ΔS ≥ ∫ (δQ / T), where S_gen = ΔS_system + ΔS_surroundings ≥ 0.`,
  },
];
