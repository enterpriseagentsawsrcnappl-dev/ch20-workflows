import { useState } from 'react';
import { QUESTIONS } from '../../content/quizzes';
import { Card, PageHeader, Pill } from '../../components/ui';

/** Check My Understanding: one answer per question is checked on request, then the explanation shows. */
export function LearnPage() {
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState(false);

  const score = QUESTIONS.filter((q) => picked[q.id] === q.answer).length;
  const answered = Object.keys(picked).length;
  const progress = Math.round((answered / QUESTIONS.length) * 100);

  return (
    <>
      <PageHeader
        eyebrow="Learn"
        title="Check My Understanding"
        subtitle={`${QUESTIONS.length} questions from this project's code and README. Pick one answer for each, then check.`}
      />

      <Card delay={0}>
        <div className="progress" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={QUESTIONS.length} aria-valuenow={answered}>
          <span style={{ width: `${progress}%` }} />
        </div>
        <p className="small muted">{answered} of {QUESTIONS.length} answered{checked ? ` · score ${score} of ${QUESTIONS.length}` : ''}</p>
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={() => setChecked(true)} disabled={answered === 0}>Check answers</button>
          <button type="button" className="btn" onClick={() => { setPicked({}); setChecked(false); }}>Reset</button>
        </div>
      </Card>

      {QUESTIONS.map((q, qi) => {
        const choice = picked[q.id];
        return (
          <fieldset key={q.id} className="card quiz enter" style={{ animationDelay: `${Math.min(qi * 50, 400)}ms` }}>
            <legend className="quiz-q">{qi + 1}. {q.question}</legend>
            {q.options.map((opt, oi) => {
              const isRight = checked && oi === q.answer;
              const isWrong = checked && choice === oi && oi !== q.answer;
              return (
                <label key={opt} className={`quiz-opt ${isRight ? 'opt-right' : ''} ${isWrong ? 'opt-wrong' : ''}`}>
                  <input
                    type="radio"
                    name={q.id}
                    value={oi}
                    checked={choice === oi}
                    onChange={() => setPicked((p) => ({ ...p, [q.id]: oi }))}
                  />
                  <span>{opt}</span>
                </label>
              );
            })}
            {checked && (
              <p className="quiz-explain small">
                <Pill tone={choice === q.answer ? 'good' : 'bad'}>{choice === q.answer ? 'correct' : choice === undefined ? 'not answered' : 'not quite'}</Pill>{' '}
                {q.explanation}
              </p>
            )}
          </fieldset>
        );
      })}
    </>
  );
}
