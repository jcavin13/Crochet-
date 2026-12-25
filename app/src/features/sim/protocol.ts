// Messages between the main thread and the sim worker (sim.worker.ts). The same driver also runs
// on the main thread when Workers are unavailable (client.ts).
import type { Graph } from '@/core/graph';
import type { ParamSet, SimConfig } from '@/core/params';
import type { BallOptions, BallReport, FormOptions, FormReport, BlockPin, BlockSummary, PinMode, ProjectReport, RegionReport, StepResult, StuffOptions, StuffReport } from '@/core/sim';

export interface MetricSummary {
  class: 'flat' | 'cup' | 'ruffle';
  A: number; W: number; Rg: number; outer_radius: number;
  axis: [number, number, number];
  centroid: [number, number, number];
}

export type ToWorker =
  | { type: 'init'; job: number; graph: Graph; params: ParamSet; config?: SimConfig; uptoRound: number; blocked: boolean; table?: boolean; pins?: BlockPin[]; pinMode?: PinMode; start?: 'grown' | 'form'; stuff?: StuffOptions; ball?: BallOptions; form?: FormOptions }
  | { type: 'upto'; job: number; round: number }
  | { type: 'blocked'; job: number; blocked: boolean }
  | { type: 'dispose'; job: number }
  /** the page has drawn the last in-between frame: the next may be sent (driver backpressure) */
  | { type: 'ack'; job: number };

export interface SimFrame {
  job: number;
  /** [3 nParticles] positions of the shown state; NaN = not made yet. */
  positions: Float32Array;
  /** Per-spring strain of the shown state (sent when the state is solved). */
  strain?: Float32Array;
  step: StepResult;
  metric?: MetricSummary;
  block?: BlockSummary;
  /** Per-region shape of a piece with rows / a border / polygon rounds (relaxed, full piece). */
  regions?: RegionReport;
  /** A project: each piece's shape, each join's verdict, the border's regions (pieces shown so far). */
  project?: ProjectReport;
  /** The stuffed state's numbers (Stuffed view, sent when solved). */
  stuffed?: StuffReport;
  /** The balloon and the pull on the lace (On a ball, sent when solved). */
  ball?: BallReport;
  /** The forms and the pull on the lace (On a form, sent when solved). */
  form?: FormReport;
  /** ms spent in step() for this frame. */
  ms: number;
  /** Did the shown state settle to the solver tolerance (sent when solved)? */
  converged?: boolean;
  /** Solver tolerances in use (see core/sim createSim). */
  accuracy: 'reference' | 'fast';
}

export type FromWorker = ({ type: 'frame' } & SimFrame) | { type: 'error'; job: number; message: string };
