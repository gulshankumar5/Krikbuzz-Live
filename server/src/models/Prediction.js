import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  matchId: { type: String, required: true },
  loop: { type: Number, required: true },
  innings: { type: Number, required: true },
  over: { type: Number, required: true },
  bucket: { type: String, enum: ['0-5', '6-10', '11+'], required: true },
  scored: { type: Boolean, default: false },
  points: { type: Number, default: 0 },
  actualRuns: { type: Number, default: null },
  createdAt: { type: Date, default: Date.now },
});

predictionSchema.index({ userId: 1, matchId: 1, loop: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, scored: 1, loop: 1, innings: 1, over: 1 });
predictionSchema.index({ matchId: 1, userId: 1 });

export const Prediction = mongoose.models.Prediction || mongoose.model('Prediction', predictionSchema);
