// @vitest-environment jsdom
//
// The free post-a-job form (voice plan stage 5).
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18n from '../i18n';
import PostJob from './PostJob';

const svc = vi.hoisted(() => ({ postJob: vi.fn(), myPosts: vi.fn(), withdraw: vi.fn() }));
vi.mock('../services/jobFeedService', () => ({ default: svc }));
vi.mock('../components/workspace/AccountShell', () => ({
  default: ({ children }) => <div>{children}</div>,
}));

const t = (k, o) => i18n.t(k, o);
const type = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  Object.values(svc).forEach((f) => f.mockReset());
  svc.myPosts.mockResolvedValue({ posts: [] });
});
afterEach(cleanup);

const renderPage = () =>
  render(
    <MemoryRouter>
      <PostJob />
    </MemoryRouter>
  );

describe('the post-a-job form', () => {
  it('sends the job for review with a link to apply', async () => {
    svc.postJob.mockResolvedValue({ post: { id: 'p1', status: 'pending' } });
    renderPage();
    type(t('postJob.fields.title'), 'Admin Officer');
    type(t('postJob.fields.company'), 'Brightpath');
    type(t('postJob.fields.location'), 'Lagos');
    type(t('postJob.fields.description'), 'Keep stock records and handle invoices. '.repeat(3));
    type(t('postJob.fields.applyUrl'), 'https://brightpath.example/jobs/1');
    type(t('postJob.fields.contactEmail'), 'hr@brightpath.example');
    fireEvent.click(screen.getByRole('button', { name: t('postJob.submit') }));
    expect(await screen.findByText(t('postJob.sentTitle'))).toBeTruthy();
    expect(svc.postJob).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Admin Officer',
        applyUrl: 'https://brightpath.example/jobs/1',
        applyEmail: '',
        employmentType: 'Full time',
      })
    );
  });

  it("shows the server's checks against the right fields", async () => {
    svc.postJob.mockRejectedValue({
      response: { status: 400, data: { errors: { title: 'too_short', apply: 'required' } } },
    });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: t('postJob.submit') }));
    expect(await screen.findByText(t('postJob.errors.short.title'))).toBeTruthy();
    expect(screen.getByText(t('postJob.errors.apply'))).toBeTruthy();
  });

  it('lists my posts with where each one stands', async () => {
    svc.myPosts.mockResolvedValue({
      posts: [
        { id: 'p1', title: 'Admin Officer', company: 'Brightpath', status: 'pending', live: false },
        {
          id: 'p2',
          title: 'Driver',
          company: 'Brightpath',
          status: 'rejected',
          note: 'Add a salary range',
          live: false,
        },
      ],
    });
    renderPage();
    expect(await screen.findByText(/Waiting for review/)).toBeTruthy();
    expect(screen.getByText(/Not approved: Add a salary range/)).toBeTruthy();
  });
});
