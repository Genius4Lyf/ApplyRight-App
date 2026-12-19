import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AccountShell from '../components/workspace/AccountShell';
import jobFeedService from '../services/jobFeedService';

// THE FREE POST-A-JOB FORM (voice plan stage 5, Dec 2026).
//
// GENIUS chose "careers feeds and a post-a-job form" on 2026-12-19. An employer fills this
// in, admin reads it, and once approved it shows in matching people's Jobs tab for 30 days.
// The server checks everything again and stores it as plain text.
const TYPES = ['Full time', 'Part time', 'Contract', 'Internship', 'Graduate trainee'];
const TYPE_KEY = {
  'Full time': 'fullTime',
  'Part time': 'partTime',
  Contract: 'contract',
  Internship: 'internship',
  'Graduate trainee': 'graduateTrainee',
};
const EMPTY = {
  title: '',
  company: '',
  location: '',
  remote: false,
  employmentType: 'Full time',
  description: '',
  applyHow: 'link',
  applyUrl: '',
  applyEmail: '',
  contactEmail: '',
};

const inputClass =
  'mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

const Field = ({ label, error, children, hint }) => (
  <div>
    <label className="block">
      <span className="text-[15px] font-semibold text-slate-800 dark:text-slate-100">{label}</span>
      {children}
    </label>
    {hint && !error && (
      <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">{hint}</p>
    )}
    {error && (
      <p role="alert" className="mt-1 text-[13.5px] text-rose-600 dark:text-rose-400">
        {error}
      </p>
    )}
  </div>
);

const statusLine = (post, t) => {
  if (post.status === 'approved' && post.live)
    return t('postJob.status.live', {
      date: post.expiresAt
        ? new Date(post.expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
        : '',
    });
  if (post.status === 'approved') return t('postJob.status.ended');
  if (post.status === 'rejected')
    return post.note
      ? t('postJob.status.rejectedNote', { note: post.note })
      : t('postJob.status.rejected');
  if (post.status === 'withdrawn') return t('postJob.status.withdrawn');
  return t('postJob.status.pending');
};

const PostJob = () => {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState('');
  const [posts, setPosts] = useState([]);

  const loadPosts = useCallback(async () => {
    try {
      const data = await jobFeedService.myPosts();
      setPosts(data?.posts || []);
    } catch {
      /* The form still works without the list. */
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const set = (k) => (e) => {
    const v = e?.target?.type === 'checkbox' ? e.target.checked : (e?.target?.value ?? e);
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((er) => ({ ...er, [k]: undefined, apply: undefined }));
  };

  const errorText = (code, field) => {
    if (!code) return '';
    if (code === 'too_short') return t(`postJob.errors.short.${field}`);
    if (code === 'too_long') return t('postJob.errors.long');
    if (code === 'required') return t('postJob.errors.apply');
    return t(`postJob.errors.invalid.${field}`);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;
    setFailed('');
    setSending(true);
    const body = {
      title: form.title,
      company: form.company,
      location: form.location,
      remote: form.remote,
      employmentType: form.employmentType,
      description: form.description,
      contactEmail: form.contactEmail,
      applyUrl: form.applyHow === 'link' ? form.applyUrl : '',
      applyEmail: form.applyHow === 'email' ? form.applyEmail : '',
    };
    try {
      await jobFeedService.postJob(body);
      setSent(true);
      setForm(EMPTY);
      loadPosts();
    } catch (err) {
      const res = err?.response;
      if (res?.status === 400 && res.data?.errors) {
        const er = { ...res.data.errors };
        if (er.applyUrl || er.applyEmail || er.apply)
          er.applyTarget = er.applyUrl || er.applyEmail || er.apply;
        setErrors(er);
      } else if (res?.status === 429) {
        setFailed(t('postJob.tooMany'));
      } else {
        setFailed(t('postJob.failed'));
      }
    } finally {
      setSending(false);
    }
  };

  const withdraw = async (id) => {
    if (!window.confirm(t('postJob.withdrawConfirm'))) return;
    try {
      await jobFeedService.withdraw(id);
      loadPosts();
    } catch {
      setFailed(t('postJob.failed'));
    }
  };

  return (
    <AccountShell>
      <div className="mx-auto w-full max-w-xl px-5 pb-24 pt-4 sm:px-8">
        <h1 className="text-[32px] font-bold leading-tight sm:text-[38px]">{t('postJob.title')}</h1>
        <p className="mt-2 text-[16px] leading-relaxed text-slate-600 dark:text-slate-300">
          {t('postJob.intro')}
        </p>

        {sent ? (
          <div className="mt-8 border-t border-black/[0.08] pt-6 dark:border-slate-800">
            <p className="text-[17px] font-semibold text-slate-900 dark:text-white">
              {t('postJob.sentTitle')}
            </p>
            <p className="mt-1 text-[16px] text-slate-600 dark:text-slate-300">
              {t('postJob.sentBody')}
            </p>
            <button
              type="button"
              onClick={() => setSent(false)}
              className="mt-5 h-11 rounded-xl border border-slate-200 px-5 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {t('postJob.another')}
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="mt-8 space-y-5">
            <Field label={t('postJob.fields.title')} error={errorText(errors.title, 'title')}>
              <input
                className={inputClass}
                value={form.title}
                onChange={set('title')}
                maxLength={120}
              />
            </Field>
            <Field label={t('postJob.fields.company')} error={errorText(errors.company, 'company')}>
              <input
                className={inputClass}
                value={form.company}
                onChange={set('company')}
                maxLength={100}
              />
            </Field>
            <Field
              label={t('postJob.fields.location')}
              error={errorText(errors.location, 'location')}
              hint={t('postJob.hints.location')}
            >
              <input
                className={inputClass}
                value={form.location}
                onChange={set('location')}
                maxLength={100}
              />
            </Field>
            <label className="flex items-center gap-3 text-[15px] text-slate-800 dark:text-slate-100">
              <input
                type="checkbox"
                checked={form.remote}
                onChange={set('remote')}
                className="h-5 w-5 rounded border-slate-300 accent-[#1c2a5e]"
              />
              {t('postJob.fields.remote')}
            </label>
            <Field label={t('postJob.fields.type')}>
              <select
                className={inputClass}
                value={form.employmentType}
                onChange={set('employmentType')}
              >
                {TYPES.map((ty) => (
                  <option key={ty} value={ty}>
                    {t(`postJob.types.${TYPE_KEY[ty]}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={t('postJob.fields.description')}
              error={errorText(errors.description, 'description')}
              hint={t('postJob.hints.description')}
            >
              <textarea
                className={`${inputClass} min-h-[180px] leading-relaxed`}
                value={form.description}
                onChange={set('description')}
                maxLength={6000}
              />
            </Field>

            <fieldset>
              <legend className="text-[15px] font-semibold text-slate-800 dark:text-slate-100">
                {t('postJob.fields.applyHow')}
              </legend>
              <div className="mt-2 inline-flex rounded-full border border-slate-200 p-1 dark:border-slate-700">
                {['link', 'email'].map((how) => (
                  <button
                    key={how}
                    type="button"
                    aria-pressed={form.applyHow === how}
                    onClick={() => set('applyHow')(how)}
                    className={`h-9 rounded-full px-4 text-[14.5px] font-semibold transition-colors ${
                      form.applyHow === how
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t(`postJob.applyHow.${how}`)}
                  </button>
                ))}
              </div>
              <div className="mt-3">
                {form.applyHow === 'link' ? (
                  <Field
                    label={t('postJob.fields.applyUrl')}
                    error={errorText(errors.applyTarget, 'applyUrl')}
                  >
                    <input
                      className={inputClass}
                      type="url"
                      inputMode="url"
                      placeholder="https://"
                      value={form.applyUrl}
                      onChange={set('applyUrl')}
                      maxLength={500}
                    />
                  </Field>
                ) : (
                  <Field
                    label={t('postJob.fields.applyEmail')}
                    error={errorText(errors.applyTarget, 'applyEmail')}
                  >
                    <input
                      className={inputClass}
                      type="email"
                      inputMode="email"
                      value={form.applyEmail}
                      onChange={set('applyEmail')}
                      maxLength={200}
                    />
                  </Field>
                )}
              </div>
            </fieldset>

            <Field
              label={t('postJob.fields.contactEmail')}
              error={errorText(errors.contactEmail, 'contactEmail')}
              hint={t('postJob.hints.contactEmail')}
            >
              <input
                className={inputClass}
                type="email"
                inputMode="email"
                value={form.contactEmail}
                onChange={set('contactEmail')}
                maxLength={200}
              />
            </Field>

            {failed && (
              <p role="alert" className="text-[15px] text-rose-600 dark:text-rose-400">
                {failed}
              </p>
            )}

            <button
              type="submit"
              disabled={sending}
              className="h-12 w-full rounded-full bg-[#1c2a5e] text-[16px] font-semibold text-white hover:bg-[#16224d] disabled:opacity-60 dark:bg-white dark:text-slate-900"
            >
              {sending ? t('postJob.sending') : t('postJob.submit')}
            </button>
            <p className="text-[13.5px] text-slate-500 dark:text-slate-400">
              {t('postJob.fineprint')}
            </p>
          </form>
        )}

        {posts.length > 0 && (
          <section className="mt-12 border-t border-black/[0.08] pt-6 dark:border-slate-800">
            <h2 className="text-[20px] font-bold">{t('postJob.yourPosts')}</h2>
            <ul className="mt-2">
              {posts.map((p) => (
                <li
                  key={p.id}
                  className="flex items-start justify-between gap-4 border-b border-black/[0.08] py-4 last:border-b-0 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-[16px] font-semibold text-slate-900 dark:text-white">
                      {p.title}
                    </p>
                    <p className="mt-0.5 text-[14.5px] text-slate-500 dark:text-slate-400">
                      {p.company} · {statusLine(p, t)}
                    </p>
                  </div>
                  {['pending', 'approved'].includes(p.status) &&
                    (p.live || p.status === 'pending') && (
                      <button
                        type="button"
                        onClick={() => withdraw(p.id)}
                        className="shrink-0 text-[14.5px] font-semibold text-slate-600 underline-offset-4 hover:underline dark:text-slate-300"
                      >
                        {t('postJob.withdraw')}
                      </button>
                    )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AccountShell>
  );
};

export default PostJob;
