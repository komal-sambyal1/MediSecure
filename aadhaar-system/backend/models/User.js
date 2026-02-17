const mongoose = require("mongoose");

// --- Nested schema for WebAuthn credentials ---
const PassKeySchema = new mongoose.Schema({
  id: {
    type: Buffer, // Credential ID as Buffer
    required: false,
  },
  publicKey: {
    type: Buffer, // Public key as Buffer
    required: false,
  },
  counter: {
    type: Number,
    required: false,
  },
  deviceType: {
    type: String,
    required: false,
  },
  backedUp: {
    type: Boolean,
    required: false,
  },
  transports: [String],
});

// --- Main User Schema ---
const UserSchema = new mongoose.Schema({
  // Aadhaar-based registration info
  aadhaar: {
    type: String,
    required: true,
    unique: true,
  },
  phone: {
    type: String,
    required: true,
  },
  otpVerified: {
    type: Boolean,
    default: false,
  },

  // Profile completion fields
  fullname: {
    type: String,
    required: false,
  },
  email: {
    type: String,
    required: true, // ✅ Now compulsory when completing profile
    unique: true,   // ✅ Optional but recommended to prevent duplicates
    match: [/^\S+@\S+\.\S+$/, "Please enter a valid email address"], // ✅ Basic format validation
  },
  dob: {
    type: String,
    required: false,
  },
  address: {
    type: String,
    required: false,
  },
  emergency: {
    type: String,
    required: false,
  },
  history: {
    type: String,
    required: false,
  },
  imagePath: {
    type: String,
    required: false,
  },

  // WebAuthn / Passkey registration info
  passKey: {
    type: PassKeySchema,
    required: false,
  },

  // Audit logs (for hospital actions)
  auditLogs: [
    {
      hospitalId: { type: String, required: true },
      action: { type: String, required: true },
      timestamp: { type: Date, default: Date.now },
    },
  ],

  // Timestamp
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("AadhaarUser", UserSchema);

