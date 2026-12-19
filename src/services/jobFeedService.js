import api from './api';

// The Jobs tab (voice plan stage 5): this week's matches from companies' own careers feeds,
// a job's fit check against the CV, saved jobs, and the free post-a-job form.
const jobFeedService = {
  getWeek: () => api.get('/job-feed').then((r) => r.data),
  getSaved: () => api.get('/job-feed/saved').then((r) => r.data),
  getJob: (id, cvId) =>
    api.get(`/job-feed/${id}`, cvId ? { params: { cv: cvId } } : undefined).then((r) => r.data),
  save: (id) => api.post(`/job-feed/${id}/save`).then((r) => r.data),
  unsave: (id) => api.delete(`/job-feed/${id}/save`).then((r) => r.data),

  postJob: (body) => api.post('/job-feed/posted', body).then((r) => r.data),
  myPosts: () => api.get('/job-feed/posted/mine').then((r) => r.data),
  withdraw: (id) => api.delete(`/job-feed/posted/${id}`).then((r) => r.data),

  // Admin
  refresh: () => api.post('/job-feed/refresh').then((r) => r.data),
  reviewList: (status = 'pending') =>
    api.get(`/job-feed/posted/review?status=${encodeURIComponent(status)}`).then((r) => r.data),
  review: (id, decision, note = '') =>
    api.post(`/job-feed/posted/${id}/review`, { decision, note }).then((r) => r.data),
};

export default jobFeedService;
