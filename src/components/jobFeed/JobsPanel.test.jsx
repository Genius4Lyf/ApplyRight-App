// @vitest-environment jsdom
//
// The Jobs tab (voice plan stage 5): this week's matches, saved jobs, and a job's fit check.
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from '../../i18n';
import JobsPanel from './JobsPanel';
import { fitLabel, postedWhen } from './jobText';

const svc = vi.hoisted(() => ({
  getWeek: vi.fn(),
  getSaved: vi.fn(),
  getJob: vi.fn(),
  save: vi.fn(),
  unsave: vi.fn(),
}));
vi.mock('../../services/jobFeedService', () => ({ default: svc }));
vi.mock('../ui/AriaLoader', () => ({ default: () => <span>loading</span> }));

const t = (k, o) => i18n.t(k, o);

const JOB = {
  id: 'j1',
  title: 'Admin Officer',
  company: 'Brightpath Logistics',
  location: 'Lagos',
  remote: false,
  postedAt: new Date().toISOString(),
  source: 'Company site',
  url: 'https://boards.example/jobs/1',
  active: true,
  saved: false,
  fit: { level: 'good', met: 6, total: 8 },
};

const renderPanel = (props = {}) =>
  render(
    <MemoryRouter>
      <JobsPanel {...props} />
    </MemoryRouter>
  );

beforeEach(() => {
  Object.values(svc).forEach((f) => f.mockReset());
});
afterEach(cleanup);

describe('the Jobs tab', () => {
  it("lists this week's jobs with their fit, where they came from and when", async () => {
    svc.getWeek.mockResolvedValue({ cv: { id: 'd1' }, weekOf: '2026-12-14', jobs: [JOB] });
    renderPanel();
    expect(await screen.findByText('Admin Officer')).toBeTruthy();
    expect(screen.getByText(t('jobFeed.subtitle', { count: 1 }))).toBeTruthy();
    expect(screen.getByText('Good fit, 2 gaps')).toBeTruthy();
    expect(screen.getByText(t('jobFeed.source.company'))).toBeTruthy();
    expect(screen.getByText(t('jobFeed.when.today'))).toBeTruthy();
  });

  it('asks for a CV first when there is none, and sends "Build my CV" to the chat', async () => {
    svc.getWeek.mockResolvedValue({ cv: null, jobs: [] });
    const onBuildCv = vi.fn();
    renderPanel({ onBuildCv });
    fireEvent.click(await screen.findByRole('button', { name: t('jobFeed.buildCv') }));
    expect(onBuildCv).toHaveBeenCalled();
  });

  it('shows saved jobs on the Saved tab', async () => {
    svc.getWeek.mockResolvedValue({ cv: { id: 'd1' }, jobs: [] });
    svc.getSaved.mockResolvedValue({ jobs: [{ ...JOB, id: 'j2', title: 'Sales Executive' }] });
    renderPanel();
    await screen.findByText(t('jobFeed.emptyWeek'));
    fireEvent.click(screen.getByRole('tab', { name: t('jobFeed.tabs.saved') }));
    expect(await screen.findByText('Sales Executive')).toBeTruthy();
  });

  it('opens a job with the fit checklist, ticking only what the CV shows', async () => {
    svc.getWeek.mockResolvedValue({ cv: { id: 'd1' }, jobs: [JOB] });
    svc.getJob.mockResolvedValue({
      job: { ...JOB, description: 'Keep stock records.' },
      cv: { id: 'd1' },
      requirements: [
        { name: 'Degree in any discipline', met: true },
        { name: 'Excel for stock records', met: false },
      ],
    });
    svc.save.mockResolvedValue({ saved: true });
    renderPanel();
    fireEvent.click(await screen.findByText('Admin Officer'));
    expect(await screen.findByText(t('jobFeed.detail.fitLine', { met: 1, total: 2 }))).toBeTruthy();
    expect(screen.getAllByText(t('jobFeed.detail.notOnCv'))).toHaveLength(1);
    const link = screen.getByRole('link', { name: new RegExp(t('jobFeed.detail.viewOriginal')) });
    expect(link.getAttribute('href')).toBe(JOB.url);
    expect(link.getAttribute('rel')).toContain('noopener');

    fireEvent.click(screen.getByRole('button', { name: t('jobFeed.detail.save') }));
    await waitFor(() => expect(svc.save).toHaveBeenCalledWith('j1'));
    fireEvent.click(screen.getByRole('button', { name: t('jobFeed.detail.back') }));
    expect(await screen.findByText('Admin Officer')).toBeTruthy();
  });

  it('says so when the jobs do not load, and tries again', async () => {
    svc.getWeek.mockRejectedValueOnce(new Error('down'));
    svc.getWeek.mockResolvedValueOnce({ cv: { id: 'd1' }, jobs: [JOB] });
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: t('jobFeed.tryAgain') }));
    expect(await screen.findByText('Admin Officer')).toBeTruthy();
  });
});

describe('fit labels and dates', () => {
  it('words each level, counting gaps', () => {
    expect(fitLabel({ level: 'strong', met: 8, total: 8 }, t)).toBe('Strong fit');
    expect(fitLabel({ level: 'good', met: 7, total: 8 }, t)).toBe('Good fit, 1 gap');
    expect(fitLabel({ level: 'stretch', met: 2, total: 6 }, t)).toBe('Stretch, 4 gaps');
  });

  it('says today, yesterday, then days ago', () => {
    const now = new Date('2026-12-19T12:00:00');
    expect(postedWhen('2026-12-19T08:00:00', t, now)).toBe('Today');
    expect(postedWhen('2026-12-18T08:00:00', t, now)).toBe('Yesterday');
    expect(postedWhen('2026-12-16T08:00:00', t, now)).toBe('3 days ago');
  });
});
