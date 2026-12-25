import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { MATCH_ID } from './matchData.js';

const Lease =
  mongoose.models.Lease ||
  mongoose.model('Lease', new mongoose.Schema({ _id: String, holder: String, renewedAt: Date }, { versionKey: false }));

// Coordinates match-clock ownership across multiple server instances so only one bowls.
export function runMatchClock({ simulator, matchId = MATCH_ID, renewMs = 2000, staleMs = 10_000, id = randomUUID() }) {
  let leading = false;
  let stopped = false;

  const startLeading = () => {
    if (stopped || leading) return;
    leading = true;
    simulator.reset();
    if (simulator.lastSeq() === 0) simulator.bowl().catch(() => {});
    simulator.start();
  };

  const stopLeading = () => {
    if (!leading) return;
    leading = false;
    simulator.stop();
  };

  async function tick() {
    const now = new Date();
    if (leading) {
      const { matchedCount } = await Lease.updateOne({ _id: matchId, holder: id }, { $set: { renewedAt: now } });
      if (!matchedCount) stopLeading();
    } else {
      const { matchedCount } = await Lease.updateOne(
        { _id: matchId, renewedAt: { $lt: new Date(now - staleMs) } },
        { $set: { holder: id, renewedAt: now } }
      );
      if (matchedCount) startLeading();
    }
  }

  const ready = Lease.updateOne({ _id: matchId }, { $set: { holder: id, renewedAt: new Date() } }, { upsert: true }).then(() =>
    startLeading()
  );
  const timer = setInterval(() => tick().catch(() => {}), renewMs);
  timer.unref();

  return {
    ready,
    isLeading: () => leading,
    async release() {
      stopped = true;
      clearInterval(timer);
      stopLeading();
      await Lease.updateOne({ _id: matchId, holder: id }, { $set: { renewedAt: new Date(0) } }).catch(() => {});
    },
  };
}
