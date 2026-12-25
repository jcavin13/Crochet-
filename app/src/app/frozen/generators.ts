// One entry point to every designer's generator, by name: the input is exactly what the designer
// page hands its generator (GeneratorCall in key.ts). Used by the freeze script (to freeze presets
// new to the catalogue), by the tripwire test (every preset's input still makes a pattern) and by
// "Regenerate with the latest designer" on a saved design that kept its spec. Heavy (it imports every
// generator): the app loads it only on demand.
import type { ParamSet } from '@/core/params';
import { generateDoily, type DoilySpec } from '@/core/generate';
import { generateOval, type OvalDesign } from '@/core/generate/oval';
import { generateMandala, planMandala, type MandalaSpec } from '@/core/generate/mandala';
import { generateSnowflake, type SnowflakeSpec } from '@/core/generate/snowflake';
import { generateEdging, type EdgingSpec } from '@/core/edging';
import { designMotif, type MotifSpec } from '@/core/motif';
import { revolve, type RevolveOptions } from '@/core/amigurumi';
import { inTerms, planBall, type BallDesign } from '@/core/ball';
import { planForm, type FormDesign } from '@/core/form';
import { inTerms as shawlInTerms, planShawl, type ShawlDesign } from '@/core/shawl';
import { nameText } from '@/core/name';
import { planPiece, type PieceDesign } from '@/core/village';
import { planMaths, type MathDesign } from '@/core/maths';
import { rewrite } from '@/core/notation';
import { animalInTerms, planAnimal, type AnimalDesign } from '@/core/animal';
import type { BlanketSpec } from '@/core/blanket';
import { designWithProject, patternText } from '@/features/blanket/withProject';
import type { GeneratorCall, GeneratorName } from './key';

type SpecIn<S> = { spec: S; params: ParamSet };

const RUN: Record<GeneratorName, (input: never) => string> = {
  doily: ({ spec, params }: SpecIn<DoilySpec>) => generateDoily(spec, params).text,
  oval: ({ spec, params }: SpecIn<OvalDesign>) => generateOval(spec, params).text,
  mandala: ({ spec, params }: SpecIn<MandalaSpec>) => generateMandala(spec, params, planMandala(spec, params)).text,
  snowflake: ({ spec, params }: SpecIn<SnowflakeSpec>) => generateSnowflake(spec, params).text,
  edging: ({ spec, params }: SpecIn<EdgingSpec>) => generateEdging(spec, params).text,
  motif: ({ spec, params }: SpecIn<MotifSpec>) => designMotif(spec, params).text,
  amigurumi: ({ options }: { options: RevolveOptions }) => revolve(options).text,
  blanket: ({ spec }: { spec: BlanketSpec }) => patternText(designWithProject(spec)),
  ball: ({ design, terms }: { design: BallDesign; terms?: 'US' | 'UK' }) => inTerms(planBall(design).text, terms ?? 'US'),
  'lace-form': ({ design, terms }: { design: FormDesign; terms?: 'US' | 'UK' }) => inTerms(planForm(design).text, terms ?? 'US'),
  // (the page writes the measures anew once the shawl has been on the board; the rows are the same)
  'lace-shawl': ({ design, terms }: { design: ShawlDesign; terms?: 'US' | 'UK' }) => shawlInTerms(planShawl(design).text, terms ?? 'US'),
  'name-snowflake': ({ name, terms, nameless }: { name: string; terms?: 'US' | 'UK'; nameless?: boolean }) => nameText(name, { terms, nameless }),
  maths: ({ design, terms }: { design: MathDesign; terms?: 'US' | 'UK' }) => { const text = planMaths(design).text; return terms === 'UK' ? rewrite(text, { terms }) : text; },
  animal: ({ design, terms }: { design: AnimalDesign; terms?: 'US' | 'UK' }) => animalInTerms(planAnimal(design).text, terms ?? 'US'),
  // (in US terms; the page puts it in the others, notes and all)
  village: ({ design }: { design: PieceDesign }) => planPiece(design).text,
};

export const GENERATORS = Object.keys(RUN) as GeneratorName[];

/** Run a designer's generator on its exact input (a deep copy, so the caller's data is untouched). */
export function runGenerator(call: GeneratorCall): string {
  const run = RUN[call.generator];
  if (!run) throw new Error(`Unknown designer: ${String(call.generator)}`);
  return run(structuredClone(call.input) as never);
}
