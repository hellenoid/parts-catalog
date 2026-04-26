import mongoose from 'mongoose';

const auctionSchema = new mongoose.Schema({
  carMake: {
    type: String,
    required: true,
    trim: true
  },
  carModel: {
    type: String,
    required: true,
    trim: true
  },
  carYear: {
    type: Number,
    required: true
  },
  carVin: {
    type: String,
    required: false, // Зробимо не обов'язковим, оскільки може бути порожнім
    trim: true,
    validate: {
      validator: function(v: string) {
        // Дозволяємо порожнє значення або рівно 17 символів
        return v === '' || v.length === 17;
      },
      message: 'VIN має містити рівно 17 символів або бути порожнім'
    }
  },
  auctionName: {
    type: String,
    required: true,
    trim: true
  },
  lotNumber: {
    type: String,
    required: true,
    trim: true
  },
  winDate: {
    type: Date,
    required: true
  },
  winPrice: {
    type: Number,
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  userName: {
    type: String,
    required: true,
    trim: true
  },
  rewardAmount: {
    type: Number,
    required: true
  },
  rewardCurrency: {
    type: String,
    default: 'USD',
    enum: ['USD', 'UAH']
  },
  rewardStatus: {
    type: String,
    default: 'pending',
    enum: ['pending', 'paid']
  },
  paidDate: {
    type: Date
  },
  containerNumber: {
    type: String,
    trim: true
  },
  engineVolume: {
    type: String,
    trim: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Видаляємо кешовану модель, якщо вона існує, щоб застосувати нову схему
if (mongoose.models.Auction) {
  delete mongoose.models.Auction;
}

const Auction = mongoose.model('Auction', auctionSchema);
export default Auction;
