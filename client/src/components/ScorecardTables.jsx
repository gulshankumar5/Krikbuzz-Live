import React, { useState } from 'react';
import { ClipboardList } from 'lucide-react';

const sr = (b) => (b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '0.0');
const econ = (b) => (b.legalBalls ? ((b.runs * 6) / b.legalBalls).toFixed(2) : '0.00');

function BattingTable({ batters, striker, captains, showActive }) {
  if (!batters || batters.length === 0) {
    return <p style={{ padding: '12px 14px', margin: 0, fontSize: '0.82rem', color: 'var(--muted)' }}>Batting lineup data will appear as deliveries arrive.</p>;
  }
  return (
    <div className="table-scroll">
      <table className="data-table num">
        <thead>
          <tr>
            <th>Batter</th>
            <th>R</th>
            <th>B</th>
            <th>4s</th>
            <th>6s</th>
            <th>SR</th>
          </tr>
        </thead>
        <tbody>
          {batters.map((b) => {
            const isStriker = showActive && !b.out && striker && b.name === striker;
            const isCap = captains.includes(b.name);
            return (
              <tr key={b.name}>
                <td className={!b.out ? 'strong' : ''}>
                  {isStriker && <span className="striker-dot" title="On strike" />}
                  {b.name}
                  {isCap ? ' (c)' : ''}
                  {!b.out ? '*' : ''}
                  {b.out && b.dismissal && <span className="dismissal">{b.dismissal}</span>}
                </td>
                <td className="strong">{b.runs}</td>
                <td>{b.balls}</td>
                <td>{b.fours}</td>
                <td>{b.sixes}</td>
                <td>{sr(b)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function BowlingTable({ bowlers, currentBowler, captains, showActive }) {
  if (!bowlers || bowlers.length === 0) {
    return <p style={{ padding: '12px 14px', margin: 0, fontSize: '0.82rem', color: 'var(--muted)' }}>Bowling figures will appear as overs progress.</p>;
  }
  return (
    <div className="table-scroll">
      <table className="data-table num">
        <thead>
          <tr>
            <th>Bowler</th>
            <th>O</th>
            <th>R</th>
            <th>W</th>
            <th>Econ</th>
          </tr>
        </thead>
        <tbody>
          {bowlers.map((b) => {
            const active = showActive && currentBowler && b.name === currentBowler;
            return (
              <tr key={b.name}>
                <td className="strong">
                  {active && <span className="striker-dot" title="Bowling now" />}
                  {b.name}
                  {captains.includes(b.name) ? ' (c)' : ''}
                </td>
                <td>{b.overs}</td>
                <td>{b.runs}</td>
                <td className="strong" style={{ color: b.wickets > 0 ? 'var(--wicket)' : undefined }}>{b.wickets}</td>
                <td>{econ(b)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ScorecardTables({ match, info }) {
  const [showFull, setShowFull] = useState(false);
  const [selectedInn, setSelectedInn] = useState(null);

  if (!match?.innings?.length) return null;
  const isCompleted = Boolean(match.result) || info?.status === 'RESULT';
  const captains = (info?.teams || []).map((t) => t.captain).filter(Boolean);
  const liveInn = match.innings.at(-1);

  const atCrease = (liveInn.batters || []).filter((b) => b.active || !b.out).slice(-2);
  const activeBowlers = (liveInn.bowlers || []).filter((b) => b.name === match.currentBowler || b.active);
  const currentBowlList = activeBowlers.length ? activeBowlers.slice(0, 1) : (liveInn.bowlers || []).slice(-1);

  const viewIdx = selectedInn !== null && match.innings[selectedInn] ? selectedInn : match.innings.length - 1;
  const viewInn = match.innings[viewIdx];

  return (
    <section className="card" aria-label="At the crease and scorecard">
      <div className="card-header">
        <h2 className="card-title display" style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <ClipboardList size={17} color="var(--accent)" />
          {isCompleted ? 'Match Scorecard' : 'At the Crease & Bowler'}
        </h2>
        <button className="btn btn-sm" onClick={() => setShowFull((v) => !v)} aria-expanded={showFull}>
          {showFull ? 'Compact View' : 'Full Scorecard'}
        </button>
      </div>

      {!showFull ? (
        <>
          <BattingTable
            batters={atCrease.length ? atCrease : (liveInn.batters || []).slice(-2)}
            striker={match.currentStriker}
            captains={captains}
            showActive={!isCompleted}
          />
          <div style={{ borderTop: '1px solid var(--border)' }}>
            <BowlingTable
              bowlers={currentBowlList}
              currentBowler={match.currentBowler}
              captains={captains}
              showActive={!isCompleted}
            />
          </div>
        </>
      ) : (
        <>
          {match.innings.length > 1 && (
            <div style={{ display: 'flex', gap: 6, padding: '10px 14px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
              {match.innings.map((inn, i) => (
                <button
                  key={inn.innings}
                  className={`btn btn-sm ${viewIdx === i ? 'btn-primary' : ''}`}
                  onClick={() => setSelectedInn(i)}
                >
                  {info.teams[i]?.short || `Inn ${inn.innings}`} {inn.runs}/{inn.wickets}
                </button>
              ))}
            </div>
          )}
          <BattingTable
            batters={viewInn.batters}
            striker={viewIdx === match.innings.length - 1 ? match.currentStriker : null}
            captains={captains}
            showActive={!isCompleted && viewIdx === match.innings.length - 1}
          />
          <div style={{ padding: '8px 14px', borderTop: '1px solid var(--border)', fontSize: '0.78rem', color: 'var(--muted)' }} className="num">
            Extras: <strong style={{ color: 'var(--text)' }}>{viewInn.extras || 0}</strong> • Total:{' '}
            <strong style={{ color: 'var(--text)' }}>{viewInn.runs}/{viewInn.wickets}</strong> ({viewInn.overs} ov)
          </div>
          {viewInn.fallOfWickets?.length > 0 && (
            <div className="fow-wrap num">
              <strong style={{ color: 'var(--text)', marginRight: 4 }}>FoW:</strong>
              {viewInn.fallOfWickets.map((f) => (
                <span key={f.wicket} className="fow-chip">
                  {f.runs}/{f.wicket} ({f.batter}, {f.over})
                </span>
              ))}
            </div>
          )}
          <div style={{ borderTop: '1px solid var(--border)' }}>
            <BowlingTable
              bowlers={viewInn.bowlers}
              currentBowler={viewIdx === match.innings.length - 1 ? match.currentBowler : null}
              captains={captains}
              showActive={!isCompleted && viewIdx === match.innings.length - 1}
            />
          </div>
        </>
      )}
    </section>
  );
}
