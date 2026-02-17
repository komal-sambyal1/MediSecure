// aadhaar-system/backend/utils/linkToken.js
const jwt = require("jsonwebtoken");
const SECRET = process.env.LINK_TOKEN_SECRET || "super-secret-change-this";

function signLinkToken(payload, opts = {}) {
  return jwt.sign(payload, SECRET, { expiresIn: "10m", ...opts });
}

function verifyLinkToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

module.exports = { signLinkToken, verifyLinkToken };
