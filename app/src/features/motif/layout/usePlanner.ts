// Planner state: saved projects (persisted, versioned), the current project's spec with
// undo / redo, the made-so-far checklist and the open step.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistentState } from '@/store';
import type { MotifDesign } from '@/core/motif/types';
import {
  DEFAULT_SPEC, freezeProjectText, historyOf, initialPlanner, migratePlanner, newProject, record, redo, sync, undo,
  type History, type LayoutProject, type LayoutSpec, type PlannerState,
} from '@/core/motif/layout';

export const PLANNER_KEY = 'motif:layout-planner';

export function usePlanner() {
  const [raw, setRaw, hydrated] = usePersistentState<PlannerState>(PLANNER_KEY, initialPlanner);
  const state = useMemo(() => migratePlanner(raw), [raw]);
  const stateRef = useRef(state);
  stateRef.current = state;
  const project = state.projects.find((p) => p.id === state.current) ?? state.projects[0];
  const [hist, setHist] = useState<{ id: string; h: History<LayoutSpec> }>(() => ({ id: project.id, h: historyOf(project.spec) }));
  useEffect(() => {
    if (hist.id !== project.id) setHist({ id: project.id, h: historyOf(project.spec) });
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // functional: several writes in one tick (a commit and a step change) must not overwrite each other
  const write = useCallback((f: (s: PlannerState) => PlannerState) => setRaw((prev: PlannerState) => { const next = f(migratePlanner(prev)); stateRef.current = next; return next; }), [setRaw]);
  const putSpec = useCallback((spec: LayoutSpec) => write((s) => ({
    ...s, projects: s.projects.map((p) => (p.id === s.current ? { ...p, spec, name: spec.name, updated: Date.now() } : p)),
  })), [write]);

  /** Commit a new spec (recorded for undo). */
  const commit = useCallback((next: LayoutSpec | ((prev: LayoutSpec) => LayoutSpec)) => {
    const s = stateRef.current;
    const cur = (s.projects.find((p) => p.id === s.current) ?? s.projects[0]).spec;
    const spec = typeof next === 'function' ? next(cur) : next;
    setHist((h) => ({ id: s.current, h: record(sync(h.id === s.current ? h.h : historyOf(cur), cur), spec) }));
    putSpec(spec);
  }, [putSpec]);
  const edit = useCallback((p: Partial<LayoutSpec>) => commit((prev) => ({ ...prev, ...p })), [commit]);

  const doUndo = useCallback(() => setHist((h) => { const u = undo(h.h); if (u !== h.h) putSpec(u.present); return { ...h, h: u }; }), [putSpec]);
  const doRedo = useCallback(() => setHist((h) => { const u = redo(h.h); if (u !== h.h) putSpec(u.present); return { ...h, h: u }; }), [putSpec]);

  const projects = {
    list: state.projects,
    select: (id: string) => write((s) => ({ ...s, current: id })),
    create: (spec: LayoutSpec = DEFAULT_SPEC) => {
      const p = newProject({ ...spec, name: uniqueName(stateRef.current.projects, spec.name) });
      write((s) => ({ ...s, projects: [...s.projects, p], current: p.id }));
    },
    duplicate: () => {
      const s = stateRef.current;
      const cur = s.projects.find((p) => p.id === s.current)!;
      const p: LayoutProject = { ...newProject({ ...cur.spec, name: uniqueName(s.projects, `${cur.spec.name} (copy)`) }), ticks: { ...cur.ticks } };
      write((x) => ({ ...x, projects: [...x.projects, p], current: p.id }));
    },
    remove: (id: string) => write((s) => {
      const rest = s.projects.filter((p) => p.id !== id);
      const list = rest.length ? rest : initialPlanner.projects;
      return { ...s, projects: list, current: list.some((p) => p.id === s.current) ? s.current : list[0].id };
    }),
    rename: (name: string) => commit((prev) => ({ ...prev, name })),
    /** Put a spec into the project with this id (created if missing) and open it. */
    load: (id: string, spec: LayoutSpec, step?: number) => write((s) => {
      const has = s.projects.some((p) => p.id === id);
      const projects = has ? s.projects.map((p) => (p.id === id ? { ...p, spec, name: spec.name, ticks: {} } : p)) : [...s.projects, newProject(spec, id)];
      return { ...s, projects, current: id, step: step ?? s.step };
    }),
  };

  const setTick = useCallback((rowId: string, n: number) => write((s) => ({
    ...s, projects: s.projects.map((p) => (p.id === s.current ? { ...p, ticks: { ...p.ticks, [rowId]: Math.max(0, n) } } : p)),
  })), [write]);
  const resetTicks = useCallback(() => write((s) => ({ ...s, projects: s.projects.map((p) => (p.id === s.current ? { ...p, ticks: {} } : p)) })), [write]);
  const setStep = useCallback((step: number) => write((s) => ({ ...s, step })), [write]);
  /** Keep copies of these designs with the current project (see LayoutProject.designs). */
  const keepDesigns = useCallback((ds: Record<string, MotifDesign>) => write((s) => ({
    ...s, projects: s.projects.map((p) => (p.id === s.current ? { ...p, designs: { ...(p.designs ?? {}), ...ds } } : p)),
  })), [write]);
  /** Keep the current project's pattern text (seed contract): once per input key, or `force` to
   *  replace it with the latest planner's text when the user asks. */
  const freezeText = useCallback((key: string, text: string, force = false) => write((s) => ({
    ...s, projects: s.projects.map((p) => (p.id === s.current ? (force ? { ...p, frozen: { text, key, at: Date.now() } } : freezeProjectText(p, key, text)) : p)),
  })), [write]);
  const isFresh = project.id === 'lp-default' && !project.updated;

  return {
    hydrated, project, spec: project.spec, step: state.step, setStep, commit, edit,
    undo: doUndo, redo: doRedo, canUndo: hist.h.past.length > 0, canRedo: hist.h.future.length > 0,
    projects, ticks: project.ticks, setTick, resetTicks, kept: project.designs ?? {}, keepDesigns, freezeText, isFresh,
  };
}

function uniqueName(list: LayoutProject[], name: string): string {
  if (!list.some((p) => p.name === name)) return name;
  let i = 2;
  while (list.some((p) => p.name === `${name} ${i}`)) i++;
  return `${name} ${i}`;
}

export type Planner = ReturnType<typeof usePlanner>;
