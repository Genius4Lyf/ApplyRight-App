// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k }) }));

import SidebarToggle from './SidebarToggle';

describe('Drawer opener icon', () => {
  it('is three left-aligned lines, each shorter than the one above', () => {
    render(<SidebarToggle onClick={() => {}} />);
    const svg = screen.getByRole('button').querySelector('svg[data-icon="drawer-menu"]');
    expect(svg).not.toBeNull();
    const ends = [...svg.querySelectorAll('path')].map((p) => {
      const [, start, len] = p.getAttribute('d').match(/^M(\d+(?:\.\d+)?) [\d.]+h(\d+)$/);
      return { start: Number(start), len: Number(len) };
    });
    expect(ends).toHaveLength(3);
    expect(new Set(ends.map((e) => e.start)).size).toBe(1);
    expect(ends[0].len).toBeGreaterThan(ends[1].len);
    expect(ends[1].len).toBeGreaterThan(ends[2].len);
  });
});
