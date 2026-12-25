import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema({
  matchId: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  role: { type: String, enum: ['fan', 'admin'], default: 'fan' },
  text: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

chatSchema.index({ matchId: 1, createdAt: -1 });

export const ChatMessage = mongoose.models.ChatMessage || mongoose.model('ChatMessage', chatSchema);
export const chatToJson = (m) => ({
  id: String(m._id),
  userId: String(m.userId),
  name: m.name,
  role: m.role || 'fan',
  text: m.text,
  createdAt: m.createdAt,
});
