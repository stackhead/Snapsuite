'use client';

import { useState } from 'react';
import { Brain, ChevronRight, RotateCcw } from 'lucide-react';

const QUESTIONS = [
  {
    q: 'When making a big decision, you…',
    options: ['Trust your gut / instinct', 'Research and analyze all facts', 'Ask friends or family for advice', 'Draw from past experience'],
  },
  {
    q: 'At social events, you…',
    options: ['Love meeting new people — crowds energize you', 'Prefer small, meaningful conversations', 'Mostly observe and listen', 'Stick with people you already know'],
  },
  {
    q: 'You prefer work that is…',
    options: ['Creative and unpredictable', 'Structured with clear rules', 'Directly helping others', 'Analytical problem-solving'],
  },
  {
    q: 'Your biggest strength is…',
    options: ['Thinking outside the box', 'Being organized and reliable', 'Understanding how people feel', 'Getting things done efficiently'],
  },
  {
    q: 'When things go wrong, you…',
    options: ['Start looking for new solutions immediately', 'Follow the established process step by step', 'Lean on others for emotional support', 'Stay calm and push through alone'],
  },
  {
    q: 'Your ideal work style is…',
    options: ['Flexible, creative, with full freedom', 'Clear deadlines and structured tasks', 'Collaborative team environment', 'Independent and self-directed'],
  },
  {
    q: 'Friends would describe you as…',
    options: ['Fun and spontaneous', 'Dependable and consistent', 'Warm and understanding', 'Driven and ambitious'],
  },
  {
    q: 'You feel most satisfied when…',
    options: ['You have created something new', 'You have completed your entire to-do list', 'You have genuinely helped someone', 'You have achieved a major goal'],
  },
];

const PERSONALITIES = [
  {
    type: 'The Visionary',
    emoji: '🔮',
    color: 'rgb(139,92,246)',
    desc: 'You see possibilities where others see walls. Creative, adaptable, and always full of ideas — you live in the world of "what could be."',
    strengths: ['Creative thinking', 'Adaptability', 'Big-picture vision', 'Enthusiasm', 'Innovation'],
    weaknesses: ['Can be disorganized', 'Easily distracted', 'May lack follow-through', 'Overthinks possibilities', 'Struggles with routine'],
  },
  {
    type: 'The Planner',
    emoji: '📋',
    color: 'rgb(59,130,246)',
    desc: 'You are the backbone of every team. Reliable, detail-oriented, and structured — when you commit, it gets done. People trust you completely.',
    strengths: ['Dependability', 'Organization', 'Consistency', 'Attention to detail', 'Follow-through'],
    weaknesses: ['Resistant to change', 'Can be too rigid', 'Overthinks risks', 'Struggles with ambiguity', 'May seem inflexible'],
  },
  {
    type: 'The Empath',
    emoji: '💚',
    color: 'rgb(16,185,129)',
    desc: 'You feel the room before you enter it. Your emotional intelligence is your superpower — people open up to you naturally and trust your warmth.',
    strengths: ['Emotional intelligence', 'Active listening', 'Teamwork', 'Conflict resolution', 'Deep loyalty'],
    weaknesses: ['People-pleasing tendency', 'Avoids confrontation', 'Gets emotionally drained', 'Neglects own needs', 'Difficulty saying no'],
  },
  {
    type: 'The Achiever',
    emoji: '🏆',
    color: 'rgb(245,158,11)',
    desc: 'You are goal-driven and results-focused. Where others hesitate, you execute. Your determination and natural leadership make things happen.',
    strengths: ['Determination', 'Leadership', 'Efficiency', 'Focus under pressure', 'Strategic thinking'],
    weaknesses: ['Can be impatient', 'Workaholic tendencies', 'Difficulty delegating', 'Can seem cold', 'Neglects self-care'],
  },
];

type Answers = Record<number, number>; // questionIndex → optionIndex (0-3 = A-D)

function getResult(answers: Answers) {
  const counts = [0, 0, 0, 0]; // A=Visionary, B=Planner, C=Empath, D=Achiever
  Object.values(answers).forEach(v => counts[v]++);
  const max = Math.max(...counts);
  const idx = counts.indexOf(max);
  return { personality: PERSONALITIES[idx], counts };
}

export function PersonalityTool() {
  const [answers, setAnswers] = useState<Answers>({});
  const [result, setResult] = useState<ReturnType<typeof getResult> | null>(null);

  const answered = Object.keys(answers).length;
  const total = QUESTIONS.length;
  const allAnswered = answered === total;

  const handleSelect = (qi: number, oi: number) => {
    if (result) return;
    setAnswers(prev => ({ ...prev, [qi]: oi }));
  };

  const handleSubmit = () => {
    if (!allAnswered) return;
    setResult(getResult(answers));
  };

  const handleReset = () => {
    setAnswers({});
    setResult(null);
  };

  if (result) {
    const { personality: p, counts } = result;
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-foreground font-semibold text-lg flex items-center gap-2">
            <Brain className="h-5 w-5 text-purple-600" />
            Your Personality
          </h2>
          <button onClick={handleReset} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground border border-border hover:bg-muted/50 px-3 py-1.5 rounded-lg transition-colors">
            <RotateCcw className="h-3.5 w-3.5" />
            Retake
          </button>
        </div>

        <div className="rounded-xl border p-5 space-y-3" style={{ borderColor: `${p.color}40`, backgroundColor: `${p.color}10` }}>
          <div className="flex items-center gap-3">
            <span className="text-4xl">{p.emoji}</span>
            <div>
              <h3 className="text-foreground text-xl font-bold">{p.type}</h3>
              <div className="flex gap-1 mt-1">
                {counts.map((c, i) => (
                  <div key={i} className="flex-1 h-1.5 rounded-full overflow-hidden bg-muted">
                    <div className="h-full rounded-full bg-white/40 transition-all" style={{ width: `${(c / total) * 100}%` }} />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <p className="text-foreground/80 text-sm leading-relaxed">{p.desc}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-green-500/20 bg-green-500/5 p-4">
            <p className="text-green-600 text-xs font-semibold uppercase tracking-wider mb-2">Strengths</p>
            <ul className="space-y-1.5">
              {p.strengths.map(s => (
                <li key={s} className="flex items-center gap-2 text-sm text-foreground/80">
                  <span className="text-green-600">✓</span> {s}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
            <p className="text-red-600 text-xs font-semibold uppercase tracking-wider mb-2">Weaknesses</p>
            <ul className="space-y-1.5">
              {p.weaknesses.map(w => (
                <li key={w} className="flex items-center gap-2 text-sm text-foreground/80">
                  <span className="text-red-600">✗</span> {w}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-foreground font-semibold text-lg flex items-center gap-2">
          <Brain className="h-5 w-5 text-purple-600" />
          Personality Snapshot
        </h2>
        <p className="text-muted-foreground text-sm mt-0.5">8 quick questions → your personality type, strengths & weaknesses</p>
      </div>

      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-purple-500 transition-all duration-300"
          style={{ width: `${(answered / total) * 100}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground -mt-3">{answered}/{total} answered</p>

      <div className="space-y-5">
        {QUESTIONS.map((q, qi) => (
          <div key={qi} className="space-y-2">
            <p className="text-sm font-medium text-foreground">
              <span className="text-purple-600 mr-1.5">Q{qi + 1}.</span>{q.q}
            </p>
            <div className="space-y-1.5">
              {q.options.map((opt, oi) => {
                const selected = answers[qi] === oi;
                return (
                  <button
                    key={oi}
                    onClick={() => handleSelect(qi, oi)}
                    className={`w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg border text-sm transition-all ${
                      selected
                        ? 'border-purple-500/60 bg-purple-500/15 text-foreground'
                        : 'border-border bg-muted/50 text-muted-foreground hover:text-foreground hover:border-primary/40 hover:bg-muted'
                    }`}
                  >
                    <span className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs shrink-0 ${
                      selected ? 'border-purple-400 bg-purple-500 text-white' : 'border-input'
                    }`}>
                      {selected ? '✓' : String.fromCharCode(65 + oi)}
                    </span>
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <button
        onClick={handleSubmit}
        disabled={!allAnswered}
        className="w-full flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white font-medium rounded-lg py-2.5 text-sm transition-colors"
      >
        <ChevronRight className="h-4 w-4" />
        {allAnswered ? 'See My Personality' : `Answer ${total - answered} more question${total - answered > 1 ? 's' : ''}`}
      </button>
    </div>
  );
}
