import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import PublicNavbar from '../components/PublicNavbar';
import Footer from '../components/Footer';
import { SEEKER_HOME } from '../lib/home';

const TIPS = [
  'Tailor your CV to every job description for better results.',
  "Use action verbs like 'Led', 'Created', and 'Optimized'.",
  'Keep your CV concise - 1-2 pages is usually best.',
  'Quantify your achievements with numbers and percentages.',
  'Proofread carefully! Typos can be a dealbreaker.',
  'Focus on results, not just responsibilities.',
  'Save your CV as a PDF to ensure formatting stays consistent.',
];

const CVTips = () => {
  const navigate = useNavigate();

  const buildCV = () => {
    const token = localStorage.getItem('token');
    navigate(token ? SEEKER_HOME : '/register');
  };

  return (
    <div className="min-h-screen pub-bg-cream font-sans text-slate-900 flex flex-col">
      <PublicNavbar />

      <main className="flex-grow pt-24 pb-16 sm:pt-28">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-12">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[#b45309] mb-4">
              CV Tips
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 mb-6 leading-tight">
              Quick wins for a stronger CV
            </h1>
            <p className="text-lg text-slate-600 leading-relaxed">
              A handful of small, high-leverage changes that make the difference between a CV that
              gets skimmed past and one that gets a callback.
            </p>
          </div>

          <ol className="space-y-6">
            {TIPS.map((tip, i) => (
              <li key={i} className="pub-paper flex gap-5 p-6">
                <span className="font-heading text-2xl font-bold text-[#e9a23b] tabular-nums shrink-0">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <p className="text-lg text-slate-700 leading-relaxed pt-1">{tip}</p>
              </li>
            ))}
          </ol>

          <div className="pub-starfield mt-16 overflow-hidden rounded-[1.75rem] text-white p-10 text-center">
            <h2 className="text-2xl sm:text-3xl font-bold mb-3 text-white">
              Let ApplyRight handle these for you
            </h2>
            <p className="text-slate-300 mb-8 max-w-xl mx-auto leading-relaxed">
              CV Studio quantifies your wins, keeps you the right length, and scores your CV Health
              live as you build.
            </p>
            <button onClick={buildCV} className="pub-btn pub-btn-gold">
              Build My CV Now <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default CVTips;
