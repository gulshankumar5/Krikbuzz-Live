import webpush from 'web-push';
import { PushSubscription } from '../models/PushSubscription.js';

export function createPush({ publicKey, privateKey, subject, sender = webpush } = {}) {
  const enabled = Boolean(publicKey && privateKey && subject);
  if (enabled) sender.setVapidDetails?.(subject, publicKey, privateKey);

  return {
    enabled,
    publicKey,
    async subscribe(sub) {
      const ok =
        sub &&
        typeof sub.endpoint === 'string' &&
        /^https:\/\//.test(sub.endpoint) &&
        typeof sub.keys?.p256dh === 'string' &&
        typeof sub.keys?.auth === 'string';
      if (!ok) return false;
      await PushSubscription.updateOne(
        { endpoint: sub.endpoint },
        { $set: { keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } } },
        { upsert: true }
      );
      return true;
    },
    unsubscribe: (endpoint) => PushSubscription.deleteOne({ endpoint }),
    async notifyWicket(ball) {
      if (!enabled) return 0;
      const payload = JSON.stringify({
        title: `WICKET! ${ball.totalRuns}/${ball.totalWickets}`,
        body: `${ball.batter || 'Batter'} (${ball.dismissal || 'out'}) off ${ball.bowler || 'Bowler'} (${ball.label})`,
      });
      let sent = 0;
      for (const s of await PushSubscription.find().lean()) {
        try {
          await sender.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 60 });
          sent += 1;
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) await PushSubscription.deleteOne({ _id: s._id });
        }
      }
      return sent;
    },
  };
}
