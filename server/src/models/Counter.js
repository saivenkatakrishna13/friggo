import mongoose from 'mongoose';

/**
 * Named sequence counters. Each document holds the last issued sequence value
 * for one name, such as 'incident'. Atomic $inc updates generate unique values
 * across concurrent requests and server restarts.
 */
const counterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: [true, 'Counter name is required'],
      trim: true,
    },
    seq: {
      type: Number,
      required: [true, 'Counter value is required'],
      default: 0,
      min: [0, 'Counter value must not be negative'],
      validate: {
        validator: (value) => Number.isSafeInteger(value),
        message: 'Counter value must be a safe integer',
      },
    },
  },
  {
    collection: 'counters',
    strict: true,
    versionKey: false,
    timestamps: false,
  }
);

const Counter = mongoose.model('Counter', counterSchema);

export default Counter;
