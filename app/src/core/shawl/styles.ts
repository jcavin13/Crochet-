/** The premade designs, a line each. The colours are suggestions. */
import type { ShawlDesign } from './types';

const c = (name: string, hex: string) => ({ name, hex });

export const STYLES: readonly ShawlDesign[] = [
  { id: 'bramble', title: 'Bramble', shape: 'triangle', idea: 'diamonds', form: 0, border: 'shells', yarn: 'dk', size: 'medium', colors: [c('Bramble', '#7a3b52')] },
  { id: 'willow', title: 'Willow path', shape: 'triangle', idea: 'leaves', form: 0, border: 'leaf points', yarn: 'dk', size: 'medium', colors: [c('Willow', '#8fa273')] },
  { id: 'low-tide', title: 'Low tide', shape: 'triangle', idea: 'bands', form: 1, border: 'open fans', yarn: 'worsted', size: 'medium', colors: [c('Sand', '#d9c6a3'), c('Sea', '#5d8f9c')] },
  { id: 'market-day', title: 'Market day', shape: 'triangle', idea: 'clusters', form: 0, border: 'shells', yarn: 'worsted', size: 'medium', colors: [c('Ink', '#34435e'), c('Mustard', '#d3a13b'), c('Cream', '#efe6d2')] },
  { id: 'frost-stars', title: 'Frost stars', shape: 'triangle', idea: 'star', form: 0, border: 'picot loops', yarn: 'dk', size: 'medium', colors: [c('Frost', '#9fb9cd')] },
  { id: 'pineapple-moon', title: 'Pineapple moon', shape: 'half circle', idea: 'pineapples', form: 0, border: 'shells', yarn: 'worsted', size: 'medium', colors: [c('Honey', '#d8ae5a')] },
  { id: 'tree-rings', title: 'Tree rings', shape: 'half circle', idea: 'bands', form: 0, border: 'open fans', yarn: 'worsted', size: 'medium', colors: [c('Bark', '#8a5a44'), c('Oat', '#e6d6ba')] },
  { id: 'lantern-row', title: 'Lantern row', shape: 'half circle', idea: 'diamonds', form: 1, border: 'leaf points', yarn: 'worsted', size: 'medium', colors: [c('Persimmon', '#cf6a4a')] },
  { id: 'fishing-boats', title: 'Fishing boats', shape: 'crescent', idea: 'diamonds', form: 0, border: 'leaf points', yarn: 'dk', size: 'medium', colors: [c('Harbour', '#4f7390')] },
  { id: 'dune-grass', title: 'Dune grass', shape: 'crescent', idea: 'bands', form: 0, border: 'shells', yarn: 'worsted', size: 'medium', colors: [c('Dune', '#e2cfa8'), c('Grass', '#8aa06a')] },
  { id: 'thin-moon', title: 'Thin moon', shape: 'crescent', idea: 'net', form: 0, border: 'picot loops', yarn: 'fingering', size: 'small', colors: [c('Moonlight', '#c9ccd6')] },
  { id: 'night-train', title: 'Night train', shape: 'crescent', idea: 'clusters', form: 0, border: 'open fans', yarn: 'worsted', size: 'medium', colors: [c('Night', '#3d3f5c'), c('Lamp', '#e9b872')] },
];
