// The Check tab's problem list: plain words under each problem, not the internal diagnostic code.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern } from '@/core/notation';
import { DiagnosticsList } from './Panels';

describe('problem list', () => {
  it('says where and how serious, and keeps the code out of the visible text', () => {
    const { diagnostics } = compilePattern('title: t\nnotation: 2\n\nRnd 1: mr, 6 sc in ring dc.\nRnd 2: sc x3 in next st, sc in each st around. (8)\n');
    expect(diagnostics.some((d) => d.code === 'E_SYNTAX')).toBe(true);
    const html = renderToStaticMarkup(<DiagnosticsList diagnostics={diagnostics} onJump={() => {}} compilerReady />);
    const visible = html.replace(/<[^>]*>/g, ' ');
    expect(visible).not.toMatch(/\b[EWI]_[A-Z_]+\b/);
    expect(visible).toMatch(/line 4, col \d+\s*·\s*error/);
    expect(html).toContain('data-code="E_SYNTAX"');
  });
});
