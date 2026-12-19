// @vitest-environment jsdom
//
// The Jobs tab (voice plan stage 5): this week's matches, saved jobs, and a job's fit check.
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from '../../i18n';
import JobsPanel from './JobsPanel';
import { descriptionBlocks, fitLabel, postedWhen, stripLinks } from './jobText';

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
  localStorage.clear();
  // Most of these read the list; the cards have their own tests below.
  localStorage.setItem('arJobsView', 'list');
});
afterEach(cleanup);

describe('the Jobs tab', () => {
  it("lists this week's jobs with their fit, where they came from and when", async () => {
    svc.getWeek.mockResolvedValue({ cv: { id: 'd1' }, weekOf: '2026-12-14', jobs: [JOB] });
    renderPanel();
    expect(await screen.findByText('Admin Officer')).toBeTruthy();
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

  it('names the CV the fit is checked against, and lets the person check another', async () => {
    svc.getWeek.mockResolvedValue({ cv: { id: 'd1' }, jobs: [JOB] });
    const cvs = [
      { id: 'd1', title: 'Operations CV' },
      { id: 'd2', title: 'Sales CV' },
    ];
    svc.getJob.mockImplementation((id, cvId) =>
      Promise.resolve({
        job: { ...JOB, description: 'Keep stock records.' },
        cv: cvId === 'd2' ? cvs[1] : cvs[0],
        bestCvId: 'd1',
        cvs,
        requirements: [{ name: 'Excel for stock records', met: cvId !== 'd2' }],
      })
    );
    renderPanel();
    fireEvent.click(await screen.findByText('Admin Officer'));
    expect(await screen.findByText('Operations CV')).toBeTruthy();
    expect(svc.getJob).toHaveBeenLastCalledWith('j1', '');

    fireEvent.click(screen.getByRole('button', { name: t('jobFeed.detail.changeCv') }));
    const list = screen.getByRole('list', { name: t('jobFeed.detail.yourCvs') });
    expect(list.textContent).toContain(t('jobFeed.detail.bestFit'));
    fireEvent.click(screen.getByRole('button', { name: /Sales CV/ }));
    await waitFor(() => expect(svc.getJob).toHaveBeenLastCalledWith('j1', 'd2'));
    expect(await screen.findByText(t('jobFeed.detail.notOnCv'))).toBeTruthy();
    expect(screen.getByText('Sales CV')).toBeTruthy();
  });

  it('shows no CV switch when the person has one CV', async () => {
    svc.getWeek.mockResolvedValue({ cv: { id: 'd1' }, jobs: [JOB] });
    svc.getJob.mockResolvedValue({
      job: JOB,
      cv: { id: 'd1', title: 'Operations CV' },
      bestCvId: 'd1',
      cvs: [{ id: 'd1', title: 'Operations CV' }],
      requirements: [{ name: 'Excel for stock records', met: true }],
    });
    renderPanel();
    fireEvent.click(await screen.findByText('Admin Officer'));
    expect(await screen.findByText('Operations CV')).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('jobFeed.detail.changeCv') })).toBeNull();
  });

  it('says so when the jobs do not load, and tries again', async () => {
    svc.getWeek.mockRejectedValueOnce(new Error('down'));
    svc.getWeek.mockResolvedValueOnce({ cv: { id: 'd1' }, jobs: [JOB] });
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: t('jobFeed.tryAgain') }));
    expect(await screen.findByText('Admin Officer')).toBeTruthy();
  });
});

describe('the jobs as cards', () => {
  const second = { ...JOB, id: 'j2', title: 'Sales Executive' };
  const topCard = async (title) =>
    (await screen.findAllByRole('button', { name: new RegExp(title) })).find(
      (b) => !b.getAttribute('aria-hidden')
    );
  beforeEach(() => {
    localStorage.setItem('arJobsView', 'cards');
    localStorage.setItem('arJobsSwipeHintSeen', '1');
    svc.getWeek.mockResolvedValue({ cv: { id: 'd1' }, weekOf: '2026-12-14', jobs: [JOB, second] });
  });

  it('shows how to swipe the first time, once', async () => {
    localStorage.removeItem('arJobsSwipeHintSeen');
    renderPanel();
    expect(await screen.findByRole('note', { name: t('jobFeed.swipe.hintTitle') })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('jobFeed.swipe.hintOk') }));
    expect(screen.queryByRole('note')).toBeNull();
    expect(localStorage.getItem('arJobsSwipeHintSeen')).toBe('1');
  });

  it('has no save or skip buttons, and says the jobs are matched on the card', async () => {
    svc.getWeek.mockResolvedValue({
      cv: { id: 'd1' },
      weekOf: '2026-12-14',
      jobs: [
        {
          ...JOB,
          fit: {
            ...JOB.fit,
            checks: [
              { name: 'Degree in any discipline', met: true },
              { name: 'Excel for stock records', met: false },
            ],
          },
        },
      ],
    });
    renderPanel();
    expect(await screen.findByText('Excel for stock records')).toBeTruthy();
    await topCard('Admin Officer');
    expect(screen.getAllByText(t('jobFeed.swipe.matched')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Save / })).toBeNull();
    expect(screen.queryByText(/Hiring/)).toBeNull();
  });

  it("names the person's best CV for the job on the card", async () => {
    svc.getWeek.mockResolvedValue({
      cv: { id: 'd1' },
      weekOf: '2026-12-14',
      jobs: [{ ...JOB, cv: { id: 'd2', title: 'Sales CV' } }],
    });
    renderPanel();
    await topCard('Admin Officer');
    expect(screen.getByText(t('jobFeed.swipe.matchedTo', { title: 'Sales CV' }))).toBeTruthy();
  });

  it('saves the job on the right, which then shows in Saved', async () => {
    svc.save.mockResolvedValue({ saved: true });
    renderPanel();
    fireEvent.keyDown(await topCard('Admin Officer'), { key: 'ArrowRight' });
    await waitFor(() => expect(svc.save).toHaveBeenCalledWith('j1'));
    expect(await topCard('Sales Executive')).toBeTruthy();
  });

  it('shows no words on the card behind the top one', async () => {
    renderPanel();
    await topCard('Admin Officer');
    expect(screen.queryByText('Sales Executive')).toBeNull();
  });

  it('skips on the left without saving, and remembers it for the week', async () => {
    renderPanel();
    fireEvent.keyDown(await topCard('Admin Officer'), { key: 'ArrowLeft' });
    expect(svc.save).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem('arJobsSkipped:2026-12-14'))).toEqual(['j1']);
    expect(await topCard('Sales Executive')).toBeTruthy();
  });

  it('says when the week is done, and offers the list and the saved jobs', async () => {
    localStorage.setItem('arJobsSkipped:2026-12-14', JSON.stringify(['j1', 'j2']));
    renderPanel();
    expect(await screen.findByText(t('jobFeed.swipe.doneTitle'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('jobFeed.swipe.seeList') }));
    expect(await screen.findByText('Admin Officer')).toBeTruthy();
    expect(localStorage.getItem('arJobsView')).toBe('list');
  });
});

describe("laying out the job's own text", () => {
  it('turns headings, bullets and paragraphs into blocks', () => {
    const text =
      'About the role\nWe move goods for shops across Lagos, and we are growing fast.\n\n' +
      "What you'll do\n• Keep stock records\n• Match invoices to deliveries\n\n" +
      'Requirements:\n• A degree in any discipline';
    expect(descriptionBlocks(text)).toEqual([
      { type: 'p', text: 'We move goods for shops across Lagos, and we are growing fast.' },
      { type: 'h', text: "What you'll do" },
      { type: 'ul', items: ['Keep stock records', 'Match invoices to deliveries'] },
      { type: 'h', text: 'Requirements' },
      { type: 'ul', items: ['A degree in any discipline'] },
    ]);
  });

  it('shows no link addresses in square brackets', () => {
    expect(
      stripLinks(
        'Read our story [https://acme.example/about] and apply. See [our values](https://acme.example/values). Jobs at https://acme.example/jobs.'
      )
    ).toBe('Read our story and apply. See our values. Jobs at acme.example/jobs.');
  });

  it('keeps a plain paragraph whole', () => {
    expect(descriptionBlocks('One line here.\nAnd the next one.')).toEqual([
      { type: 'p', text: 'One line here. And the next one.' },
    ]);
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
