import React, { useState } from 'react';
import { MapPin, Trophy } from 'lucide-react';
import { currentOverBalls, partnership } from '@shared/score.js';
import { BallMark } from './BallMark.jsx';

export function MatchHeroSkeleton() {
  return (
    <div className="hero-card" aria-hidden="true">
      <div className="skeleton" style={{ height: 18, width: 220 }} />
      <div className="skeleton" style={{ height: 84, marginTop: 14 }} />
      <div className="skeleton" style={{ height: 34, marginTop: 14 }} />
    </div>
  );
}

export function TeamBadge({ team, index, small = false }) {
  const [imgErr, setImgErr] = useState(false);
  if (team?.flag && !imgErr) {
    return (
      <img
        src={team.flag}
        alt={`${team.name} flag`}
        className={`crest-img ${small ? 'sm' : ''}`}
        onError={() => setImgErr(true)}
      />
    );
  }
  return (
    <span className={`crest ${index === 0 ? 'a' : 'b'} ${small ? 'sm' : ''}`} aria-hidden="true">
      {team?.short || 'TM'}
    </span>
  );
}

function TeamSide({ team, index, inn, batting, right }) {
  const sideCls = batting ? (index === 0 ? 'batting-a' : 'batting-b') : '';
  return (
    <div className={`team-side ${sideCls} ${right ? 'right' : ''}`}>
      <div className="team-row">
        <TeamBadge team={team} index={index} />
        <h2 className="team-name display">{team.name}</h2>
      </div>
      <p className={`team-score display num ${batting ? '' : 'dim'}`} aria-live={batting ? 'polite' : 'off'}>
        {inn ? `${inn.runs}/${inn.wickets}` : '—'}
      </p>
      <p className="team-overs num">
        {inn ? `${inn.overs} ov` : 'Yet to bat'}
        {batting && <span className="batting-tag">Batting</span>}
      </p>
    </div>
  );
}

export function MatchHero({ info, match }) {
  const idx = match.innings.length - 1;
  const inn = idx >= 0 ? match.innings[idx] : null;
  const isCompleted = Boolean(match.result) || info.status === 'RESULT';
  const chase = !isCompleted ? match.chase : null;
  const innBalls = idx >= 0 ? match.inningsBalls[idx] || [] : [];
  const stand = partnership(innBalls);
  const thisOver = currentOverBalls(innBalls);
  const totalBalls = (info.oversPerInnings || 20) * 6;
  const pct = isCompleted
    ? 100
    : inn
      ? Math.min(100, (chase && match.target ? inn.runs / match.target : inn.legalBalls / totalBalls) * 100)
      : 0;

  const statusText =
    match.result ||
    (chase
      ? `Need ${chase.need} from ${chase.ballsLeft} ball${chase.ballsLeft === 1 ? '' : 's'}`
      : info.statusText || (match.target ? `Target ${match.target}` : '1st Innings Live'));

  const probA = match.winProbTeam1 ?? 50;
  const probB = 100 - probA;

  const badge = isCompleted ? (
    <span className="badge-done">MATCH COMPLETE</span>
  ) : info.status === 'DEMO' ? (
    <span className="badge-demo">● DEMO MATCH</span>
  ) : info.status === 'TOSS' || info.status === 'UPCOMING' ? (
    <span className="badge-toss">{info.status}</span>
  ) : (
    <span className="badge-live">● LIVE</span>
  );

  return (
    <section className="hero-card" aria-label="Live scoreboard">
      <div className="hero-top">
        <span className="hero-venue">
          <MapPin size={13} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--accent)' }} />
          <span>{info.title} • {info.venue}</span>
        </span>
        {badge}
      </div>

      {inn ? (
        <>
          <div className="hero-grid">
            <TeamSide team={info.teams[0]} index={0} inn={match.innings[0]} batting={idx === 0 && !isCompleted} />

            <div className="hero-center" aria-live="polite">
              <p className="hero-status display">
                {isCompleted && <Trophy size={20} style={{ color: 'var(--six)', verticalAlign: -3, marginRight: 6 }} />}
                {statusText}
              </p>
              {!isCompleted && (
                <>
                  <div className="progress-track" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="chip-row num">
                    {match.target && <span className="stat-chip">Target <b>{match.target}</b></span>}
                    <span className="stat-chip">CRR <b>{Number(inn.runRate || 0).toFixed(2)}</b></span>
                    {chase ? (
                      <span className={`stat-chip ${chase.requiredRate > inn.runRate + 2 ? 'hot' : ''}`}>
                        RRR <b>{chase.requiredRate.toFixed(2)}</b>
                      </span>
                    ) : inn.legalBalls >= 12 ? (
                      <span className="stat-chip">Proj <b>{Math.round((inn.runRate || 0) * (info.oversPerInnings || 20))}</b></span>
                    ) : null}
                    {stand.balls > 0 && (
                      <span className="stat-chip">P&apos;ship <b>{stand.runs} ({stand.balls})</b></span>
                    )}
                  </div>
                </>
              )}
            </div>

            <TeamSide team={info.teams[1]} index={1} inn={match.innings[1]} batting={idx === 1 && !isCompleted} right />
          </div>

          {!isCompleted && (
            <div className="winprob" aria-label={`Win probability: ${info.teams[0].short} ${probA}%, ${info.teams[1].short} ${probB}%`}>
              <div className="winprob-labels num">
                <span>{info.teams[0].short} {probA}%</span>
                <span style={{ color: 'var(--muted)', fontWeight: 600 }}>WIN PROBABILITY</span>
                <span>{probB}% {info.teams[1].short}</span>
              </div>
              <div className="winprob-bar">
                <div className="winprob-a" style={{ width: `${probA}%` }} />
                <div className="winprob-b" style={{ width: `${probB}%` }} />
              </div>
            </div>
          )}

          {thisOver.length > 0 && (
            <div className="over-strip" aria-label="This over deliveries">
              <span className="num" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--muted)', flexShrink: 0 }}>
                Over {thisOver[0].over}
              </span>
              {thisOver.map((b) => <BallMark key={b.seq} ball={b} />)}
            </div>
          )}
        </>
      ) : (
        <div style={{ padding: '16px 0', textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <TeamBadge team={info.teams[0]} index={0} />
              <strong className="display" style={{ fontSize: '1.5rem' }}>{info.teams[0]?.name}</strong>
            </div>
            <span style={{ color: 'var(--muted)', fontWeight: 700 }}>vs</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <strong className="display" style={{ fontSize: '1.5rem' }}>{info.teams[1]?.name}</strong>
              <TeamBadge team={info.teams[1]} index={1} />
            </div>
          </div>
          <p className="hero-status display" style={{ fontSize: '1.5rem' }}>
            {info.statusText || 'Waiting for the first ball...'}
          </p>
        </div>
      )}
    </section>
  );
}
