import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import AdminLayout from '../../components/Admin/AdminLayout';
import jobFeedService from '../../services/jobFeedService';

// Jobs posted with the free post-a-job form wait here until someone reads them. Approving
// puts a job in matching people's Jobs tab for 30 days; turning it down keeps it hidden,
// and the note is shown to the person who posted it.
const STATUSES = [
  ['pending', 'Waiting'],
  ['approved', 'Approved'],
  ['rejected', 'Turned down'],
  ['withdrawn', 'Taken down'],
];

const AdminJobPosts = () => {
  const [status, setStatus] = useState('pending');
  const [posts, setPosts] = useState(null);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setPosts(null);
    try {
      const data = await jobFeedService.reviewList(status);
      setPosts(data?.posts || []);
    } catch {
      toast.error('Could not load posted jobs');
      setPosts([]);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (id, decision) => {
    setBusy(id);
    try {
      await jobFeedService.review(id, decision, notes[id] || '');
      toast.success(decision === 'approve' ? 'Approved. It is live for 30 days.' : 'Turned down');
      load();
    } catch {
      toast.error('Could not save that');
    } finally {
      setBusy(null);
    }
  };

  const [reading, setReading] = useState(false);
  const readFeeds = async () => {
    setReading(true);
    try {
      const r = await jobFeedService.refresh();
      toast.success(
        `Read ${r.sources} feeds: ${r.kept} jobs in Nigeria${r.failed?.length ? `, ${r.failed.length} failed` : ''}`
      );
    } catch {
      toast.error('Could not read the careers feeds');
    } finally {
      setReading(false);
    }
  };

  return (
    <AdminLayout>
      <div className="max-w-3xl">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold">Posted jobs</h1>
          <button
            type="button"
            onClick={readFeeds}
            disabled={reading}
            className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-800 disabled:opacity-50"
          >
            {reading ? 'Reading…' : 'Read careers feeds now'}
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Read each one before it goes live. Check that the company is real, the job is real, and
          the way to apply goes to the company.
        </p>
        <div className="mt-5 flex gap-5 border-b border-slate-200">
          {STATUSES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatus(id)}
              className={`-mb-px border-b-2 pb-2 text-sm font-semibold ${
                status === id
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {posts === null && <p className="py-10 text-sm text-slate-500">Loading…</p>}
        {posts && posts.length === 0 && (
          <p className="py-10 text-sm text-slate-500">Nothing here.</p>
        )}
        <ul>
          {(posts || []).map((p) => (
            <li key={p.id} className="border-b border-slate-200 py-6">
              <p className="text-sm text-slate-500">{p.company}</p>
              <p className="text-lg font-semibold text-slate-900">{p.title}</p>
              <p className="mt-1 text-sm text-slate-500">
                {[p.location, p.remote ? 'Remote' : '', p.employmentType]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {p.description}
              </p>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-slate-500">Apply</dt>
                <dd className="break-all text-slate-800">{p.url || p.applyEmail}</dd>
                <dt className="text-slate-500">Contact</dt>
                <dd className="break-all text-slate-800">{p.contactEmail}</dd>
              </dl>
              {status === 'rejected' && p.note && (
                <p className="mt-2 text-sm text-slate-600">Note: {p.note}</p>
              )}
              {(status === 'pending' || status === 'approved') && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {status === 'pending' && (
                    <button
                      type="button"
                      disabled={busy === p.id}
                      onClick={() => decide(p.id, 'approve')}
                      className="h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                  <input
                    value={notes[p.id] || ''}
                    onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))}
                    placeholder="Note for the poster (optional)"
                    maxLength={300}
                    className="h-10 min-w-[220px] flex-1 rounded-xl border border-slate-200 px-3 text-sm"
                  />
                  <button
                    type="button"
                    disabled={busy === p.id}
                    onClick={() => decide(p.id, 'reject')}
                    className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-800 disabled:opacity-50"
                  >
                    {status === 'approved' ? 'Take down' : 'Turn down'}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </AdminLayout>
  );
};

export default AdminJobPosts;
