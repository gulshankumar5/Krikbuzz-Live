import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema({
  matchId: { type: String, required: true },
  seq: { type: Number, required: true },
  loop: { type: Number, required: true, default: 1 },
  innings: { type: Number, required: true },
  over: { type: Number, required: true },
  ball: { type: Number, required: true },
  legal: { type: Boolean, required: true },
  batRuns: { type: Number, default: 0 },
  extraRuns: { type: Number, default: 0 },
  extraType: { type: String, enum: ['wide', 'noball', 'bye', 'legbye', null], default: null },
  runs: { type: Number, required: true },
  wicket: { type: Boolean, default: false },
  dismissal: { type: String, default: null },
  batter: { type: String, default: null },
  bowler: { type: String, default: null },
  totalRuns: { type: Number, required: true },
  totalWickets: { type: Number, required: true },
  totalLegalBalls: { type: Number, required: true },
  inningsEnd: { type: Boolean, default: false },
  commentary: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
});

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, loop: 1, innings: 1, over: 1 });

export const Ball = mongoose.models.Ball || mongoose.model('Ball', ballSchema);

export const ballToJson = (b) => ({
  matchId: b.matchId,
  seq: b.seq,
  loop: b.loop,
  innings: b.innings,
  over: b.over,
  ball: b.ball,
  label: `${Math.max(0, b.over - 1)}.${b.ball}`,
  legal: b.legal,
  batRuns: b.batRuns,
  extraRuns: b.extraRuns,
  extraType: b.extraType,
  runs: b.runs,
  wicket: b.wicket,
  dismissal: b.dismissal,
  batter: b.batter,
  bowler: b.bowler,
  totalRuns: b.totalRuns,
  totalWickets: b.totalWickets,
  totalLegalBalls: b.totalLegalBalls,
  inningsEnd: b.inningsEnd,
  commentary: b.commentary,
  createdAt: b.createdAt,
});
