import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout';
import { APP_NAME, RULES } from '../config';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12" aria-labelledby={title.replace(/\W+/g, '-')}>
      <h2 id={title.replace(/\W+/g, '-')} className="text-2xl font-bold tracking-tight">
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-lg leading-relaxed text-mute">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <PublicLayout>
      <article className="mx-auto w-full max-w-3xl px-4 pb-4 pt-12 sm:px-6 lg:pt-16">
        <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">About {APP_NAME}</h1>
        <p className="mt-5 text-xl leading-relaxed text-mute">
          {APP_NAME} is a quiz game built around one idea: your time is the score. Answer well and you earn more time to keep playing. Answer badly and the clock runs out.
        </p>

        <Section title="How a round works">
          <p>
            Every round starts with {RULES.startSeconds} seconds in your time bank. A right answer adds {RULES.bonusSeconds.easy} seconds on an easy question, {RULES.bonusSeconds.medium} on a medium one and {RULES.bonusSeconds.hard} on a hard one. A wrong answer takes away{' '}
            {RULES.penaltySeconds}. The bank tops out at {RULES.maxSeconds} seconds so a round cannot go on forever.
          </p>
          <p>
            Points come from the same answers. Harder questions are worth more, and a streak of right answers raises your multiplier. In the last {RULES.doubleUnderSeconds} seconds of your bank, right answers score double, so the end of a round is where runs are won.
          </p>
        </Section>

        <Section title="Ways to play">
          <p>
            Solo rounds let you chase your own best score in a category. Duels match you with another player near your rating, and you both answer the same questions. Tournaments run daily, weekly and monthly, with every entrant getting the same set of questions and the top
            scores sharing a prize pool.
          </p>
          <p>Daily quests, a play streak and badges give you something to aim for between rounds, and the leaderboard shows who is climbing this week, this month and of all time.</p>
        </Section>

        <Section title="Fair play">
          <p>
            The server keeps the clock and checks every answer. Nothing about the timer or the score is decided in your browser, so there is nothing to tamper with. Everyone plays by the same rules, and questions are reviewed before they go live.
          </p>
        </Section>

        <Section title="Points">
          <p>
            You earn points by playing, finishing quests and unlocking badges, and tournament prizes are paid in points too. Points are for fun and bragging rights. They have no cash value and cannot be bought, sold or withdrawn.
          </p>
        </Section>

        <section className="glass mt-14 p-6 sm:p-8">
          <h2 className="text-xl font-bold tracking-tight">Questions, ideas or a bug to report?</h2>
          <p className="mt-2 text-mute">We read every message.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/contact" className="btn btn-primary">
              Contact us
            </Link>
            <Link to="/login" className="btn btn-ghost">
              Play free
            </Link>
          </div>
        </section>
      </article>
    </PublicLayout>
  );
}
