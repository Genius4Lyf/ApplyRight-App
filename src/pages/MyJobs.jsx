import React from 'react';
import AccountShell from '../components/workspace/AccountShell';
import JobsPanel from '../components/jobFeed/JobsPanel';

// The Jobs tab as a page of its own, for a computer (no bottom nav) and for links. On a
// phone in Aria Studio the same panel opens in place from the bottom nav's Jobs tab.
//
// /jobs was already taken by the older public job search, which is left alone here.
const MyJobs = () => (
  <AccountShell>
    <JobsPanel className="!h-auto" />
  </AccountShell>
);

export default MyJobs;
