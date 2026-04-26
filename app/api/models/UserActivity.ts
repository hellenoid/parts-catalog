import mongoose from 'mongoose';

const userActivitySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  path: {
    type: String,
    required: true
  },
  method: {
    type: String,
    required: true
  },
  query: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  ip: {
    type: String,
    default: null
  },
  userAgent: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

// Індекс для швидкого пошуку за користувачем та часом
userActivitySchema.index({ userId: 1, timestamp: -1 });

// Видаляємо кешовану модель, якщо вона існує
if (mongoose.models.UserActivity) {
  delete mongoose.models.UserActivity;
}

const UserActivity = mongoose.model('UserActivity', userActivitySchema);
export default UserActivity;
