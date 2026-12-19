import React from 'react';
import JobsPanel from '../components/jobFeed/JobsPanel';
import JobDetail from '../components/jobFeed/JobDetail';
import StudioBottomNav from '../components/ariaStudio/StudioBottomNav';
import PostJob from './PostJob';
import MyJobs from './MyJobs';
import AccountShell from '../components/workspace/AccountShell';
import jobFeedService from '../services/jobFeedService';
import { applyPaletteClass } from '../utils/palette';

// Screenshot harness (do not merge): sample data only.
const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const JOBS = [
  { id: 'a', title: 'Graduate Trainee, Customer Experience', company: 'Coastline Energy', location: 'Port Harcourt', postedAt: day(0), source: 'Company site', url: 'https://example.com/1', active: true, cv: { id: 'd1', title: 'Customer Service CV' }, fit: { level: 'strong', met: 7, total: 8, checks: [{ name: 'Degree in any discipline', met: true }, { name: 'Customer service experience', met: true }, { name: 'Good written English', met: true }, { name: 'Willing to work in Port Harcourt', met: true }] } },
  { id: 'b', title: 'Admin Officer', company: 'Brightpath Logistics', location: 'Lagos', postedAt: day(2), source: 'Posted on ApplyRight', url: '', applyEmail: 'jobs@brightpath.example', active: true, fit: { level: 'good', met: 6, total: 8, checks: [{ name: 'Degree in any discipline', met: true }, { name: 'Customer service experience', met: true }, { name: 'Excel for stock records', met: false }, { name: 'Handling supplier invoices', met: false }] } },
  { id: 'c', title: 'Customer Service Associate', company: 'Halcyon Bank', location: 'Lagos', postedAt: day(2), source: 'Company site', url: 'https://example.com/3', active: true, fit: { level: 'strong', met: 6, total: 6 } },
  { id: 'd', title: 'Junior Data Analyst', company: 'Kora Health', location: '', remote: true, postedAt: day(3), source: 'Company site', url: 'https://example.com/4', active: true, fit: { level: 'stretch', met: 1, total: 6, checks: [{ name: 'SQL', met: false }, { name: 'Python or R', met: false }, { name: 'Degree in a numbers subject', met: true }, { name: 'Dashboards in Power BI', met: false }, { name: 'A year of data work', met: false }, { name: 'Clear written English', met: false }] } },
  { id: 'e', title: 'Sales Executive', company: 'Nwafor Motors', location: 'Port Harcourt', postedAt: day(4), source: 'Company site', url: 'https://example.com/5', active: true, fit: { level: 'good', met: 5, total: 6 } },
];
const params = new URLSearchParams(window.location.search);
const view = params.get('view') || 'feed';
try {
  localStorage.setItem('arJobsView', params.get('as') || 'cards');
  localStorage.removeItem('arJobsSkipped:2026-12-14');
  if (params.get('hint') === '1') localStorage.removeItem('arJobsSwipeHintSeen');
  else localStorage.setItem('arJobsSwipeHintSeen', '1');
} catch {
  /* demo */
}
jobFeedService.getWeek = async () =>
  view === 'nocv' ? { cv: null, jobs: [] } : { cv: { id: 'd' }, weekOf: '2026-12-14', jobs: JOBS };
jobFeedService.getSaved = async () => ({ jobs: [JOBS[1]] });
jobFeedService.save = async () => ({ saved: true });
const CVS = [
  { id: 'd1', title: 'CV for Customer Service Representative' },
  { id: 'd4', title: "Daniel's Original CV (copy)" },
  { id: 'd5', title: "Daniel's CV" },
  { id: 'd6', title: "Daniel's Original CV" },
  { id: 'd7', title: 'CV for Operations and Maintenance Technician' },
  { id: 'd2', title: 'CV for Operations and Maintenance Technician (copy)' },
  { id: 'd3', title: 'Sales CV' },
];
if (params.get('theme')) { try { localStorage.setItem('applyright-palette', params.get('theme')); } catch { /* demo */ } applyPaletteClass(params.get('theme'), true); }
jobFeedService.getJob = async (id, cvId) => ({
  cvs: CVS,
  bestCvId: 'd2',
  job: {
    ...JOBS.find((j) => j.id === id),
    employmentType: 'Full time',
    url: 'https://example.com/2',
    source: 'Company site',
    description:
      "About the role\nBrightpath moves goods for shops across Lagos, and our operations team keeps it all running. Read our story [https://brightpath.example/about] and see [our values](https://brightpath.example/values). We\u2019re looking for an admin officer who likes order.\n\nWhat you\u2019ll do\n\u2022 Keep stock records up to date in Excel\n\u2022 Match supplier invoices to deliveries\n\u2022 Look after the front desk and visitors\n\nWhat you\u2019ll need\n\u2022 A degree in any discipline\n\u2022 Some customer service experience\n\u2022 Comfort with spreadsheets\n\nWhat we offer\nHealth cover, a transport allowance and a team that will teach you the trade. More at https://brightpath.example/careers.",
  },
  cv: CVS.find((c) => c.id === (cvId || 'd2')),
  requirements: [
    { name: 'Degree in any discipline', met: true },
    { name: 'Customer service experience', met: true },
    { name: 'Excel for stock records', met: false },
    { name: 'Handling supplier invoices', met: false },
    { name: 'Good written English', met: true },
    { name: 'Front desk or reception work', met: true },
    { name: 'NYSC completed', met: true },
    { name: 'Lives in or near Lagos', met: true },
  ],
});
jobFeedService.myPosts = async () => ({
  posts: [
    { id: 'p1', title: 'Admin Officer', company: 'Brightpath Logistics', status: 'approved', live: true, expiresAt: day(-28) },
    { id: 'p2', title: 'Dispatch Rider', company: 'Brightpath Logistics', status: 'pending', live: false },
  ],
});

const JobsDemo = () => {
  React.useEffect(() => {
    const th = params.get('theme');
    if (!th) return undefined;
    const id = setTimeout(() => applyPaletteClass(th, true), 300);
    return () => clearTimeout(id);
  }, []);
  if (view === 'post') return <PostJob />;
  if (view === 'desk') return <MyJobs />;
  if (view === 'deskdetail')
    return (
      <AccountShell>
        <JobDetail id="b" onBack={() => {}} />
      </AccountShell>
    );
  return (
    <div className="flex h-[100dvh] flex-col bg-white dark:bg-slate-900">
      <div className="min-h-0 flex-1">
        {view === 'detail' ? <div className="ar-jobs h-full"><JobDetail id="b" onBack={() => {}} /></div> : <JobsPanel onBuildCv={() => {}} onOpenMenu={() => {}} />}
      </div>
      {view !== 'detail' && <StudioBottomNav tab="jobs" onSelect={() => {}} />}
    </div>
  );
};

export default JobsDemo;
