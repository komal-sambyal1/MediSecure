// backend/server.js
require("dotenv").config(); 
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = 5000;

const axios = require("axios"); // For Fast2SMS API


const FAST2SMS_KEY = process.env.FAST2SMS_API_KEY;


// Middleware
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(express.static(path.join(__dirname, "../frontend"))); // Serve static frontend

// MongoDB connection
mongoose.connect(
  "mongodb://localhost:27017"
);
const db = mongoose.connection;
db.on("error", console.error.bind(console, "❌ MongoDB connection error:"));
db.once("open", () => {
  console.log("✅ Connected to MongoDB");
});

// Multer config
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = path.join(__dirname, "uploads");
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath);
    }
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix =
      Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + "-" + file.originalname);
  },
});

const upload = multer({ storage: storage });

// Models
const User = require("./models/User");
const Hospital = require("./models/Hospital");
const Doctor = require("./models/Doctor");
// Audit Logging (keep last 10 unique doctors)
// =======================
async function logAuditToUser({ aadhaar, phone, hospitalId, action }) {
  try {
    const entry = { hospitalId, action, timestamp: new Date() };

    // Step 1: Push the new entry
    await User.updateOne(
      { aadhaar, phone },
      { $push: { auditLogs: entry } }
    );

    // Step 2: Fetch updated user logs
    const user = await User.findOne({ aadhaar, phone }, { auditLogs: 1 });

    if (user && user.auditLogs.length > 0) {
      // Get unique doctor/hospital IDs in order
      const uniqueIds = [];
      user.auditLogs.forEach(log => {
        if (!uniqueIds.includes(log.hospitalId)) uniqueIds.push(log.hospitalId);
      });

      // Step 3: Keep only the last 10 unique doctor IDs
      const maxDoctors = 10;
      if (uniqueIds.length > maxDoctors) {
        const idsToRemove = uniqueIds.slice(0, uniqueIds.length - maxDoctors);

        const filteredLogs = user.auditLogs.filter(
          log => !idsToRemove.includes(log.hospitalId)
        );

        await User.updateOne(
          { aadhaar, phone },
          { $set: { auditLogs: filteredLogs } }
        );
      }
    }
  } catch (err) {
    console.error("❌ Failed to log audit:", err);
  }
}
// Routes
app.get("/", (req, res) => {
  res.send("API is working!");
});

// ✅ User Registration (basic Aadhaar + Phone only)
// ✅ User Registration (basic Aadhaar + Phone + Email)
app.post("/register", async (req, res) => {
  try {
    const { aadhaar, phone, email } = req.body;

    if (!aadhaar || !phone) {
      return res.status(400).json({
        success: false,
        message: "Aadhaar and phone are required",
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ aadhaar, phone });
    if (existingUser) {
      return res.json({
        success: true,
        message: "User already registered",
      });
    }

    // Save new user with Aadhaar, Phone, and Email
    const newUser = new User({ aadhaar, phone, email });
    await newUser.save();

    res.json({ success: true, message: "Registered successfully" });
  } catch (err) {
    console.error("❌ Error registering user:", err);
    res
      .status(500)
      .json({ success: false, message: "Error registering user" });
  }
});


// ✅ Save / Update Profile (full details + mandatory image)
// ✅ Save / Update Profile (full details + mandatory image)
app.post("/save-profile", upload.single("image"), async (req, res) => {
  try {
    const { fullname, dob, address, aadhaar, phone, emergency, history, email } = req.body;

    // Aadhaar & Phone required
    if (!aadhaar || !phone) {
      return res.status(400).json({
        success: false,
        message: "Aadhaar and phone are required",
      });
    }

    // ✅ Image must be uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Profile image is required",
      });
    }

    // Build profile object
    const profileData = {
      fullname,
      dob,
      address,
      aadhaar,
      phone,
      emergency,
      history,
      email, // ✅ Include email
      imagePath: "uploads/" + req.file.filename,
    };

    // Update or create user
    const updatedUser = await User.findOneAndUpdate(
      { aadhaar },
      { $set: profileData },
      { new: true, upsert: true }
    );

    res.json({
      success: true,
      message: "Successfully saved the data",
      user: updatedUser,
    });
  } catch (err) {
    console.error("❌ Error saving profile:", err);
    /*res
      .status(500)
      .json({ success: false, message: "Error saving profile" });*/
  }
});


// ✅ Get user by Aadhaar + Phone (Login)
app.get("/getUser", async (req, res) => {
  const { aadhaar, phone } = req.query;
  try {
    const user = await User.findOne({ aadhaar, phone });
    if (!user) return res.status(404).send("User not found");
    res.json(user);
  } catch (err) {
    console.error("❌ Error:", err);
    res.status(500).send("Server error");
  }
});

// ✅ Hospital Registration
app.post("/hospital-register", async (req, res) => {
  const { hospitalId, password } = req.body;
  if (!hospitalId || !password) {
    return res.status(400).send("Hospital ID and password are required.");
  }
  try {
    const existingHospital = await Hospital.findOne({ hospitalId });
    if (existingHospital) {
      return res.status(409).send("Hospital ID already exists.");
    }

    const newHospital = new Hospital({ hospitalId, password });
    await newHospital.save();
    res.status(201).send("Hospital registered successfully");
  } catch (err) {
    console.error("❌ Error during hospital registration:", err);
    res.status(500).send("Server error");
  }
});

// ✅ Hospital Login
app.post("/hospital-login", async (req, res) => {
  const { hospitalId, password } = req.body;
  try {
    const hospital = await Hospital.findOne({ hospitalId, password });
    if (!hospital)
      return res.status(401).send("Invalid hospital ID or password.");
    res.status(200).send("Login successful");
  } catch (err) {
    console.error("❌ Error during hospital login:", err);
    res.status(500).send("Server error");
  }
});


// Doctor Registration
app.post("/doctor-register", async (req, res) => {
  const { doctorId, password } = req.body;
  if (!doctorId || !password) {
    return res.status(400).send("Doctor ID and password are required.");
  }
  try {
    const existingDoctor = await Doctor.findOne({ doctorId });
    if (existingDoctor) {
      return res.status(409).send("Doctor ID already exists.");
    }
    const newDoctor = new Doctor({ doctorId, password });
    await newDoctor.save();
    res.status(201).send("Doctor registered successfully");
  } catch (err) {
    console.error("❌ Error during doctor registration:", err);
    res.status(500).send("Server error");
  }
});

// Doctor Login
app.post("/doctor-login", async (req, res) => {
  const { doctorId, password } = req.body;
  try {
    const doctor = await Doctor.findOne({ doctorId, password });
    if (!doctor) return res.status(401).send("Invalid doctor ID or password.");
    res.status(200).send("Login successful");
  } catch (err) {
    console.error("❌ Error during doctor login:", err);
    res.status(500).send("Server error");
  }
});

// ✅ Hospital Access Patient Data
app.get("/hospital-getUser", async (req, res) => { 
  let { aadhaar, phone ,hospitalId } = req.query;
  try {
    aadhaar = aadhaar ? aadhaar.trim() : "";
    phone = phone ? phone.trim() : "";

    if (!aadhaar || !phone) {
      return res.status(400).send("Aadhaar and phone are required");
    }

    const user = await User.findOne({ aadhaar, phone }).lean();
    if (!user) {
      return res.status(404).send("Patient not found");
    }
     

    if (user.imagePath) {
      user.imagePath = user.imagePath.replace(/\\/g, "/");
    }

    // ✅ Save to audit logs
    await logAuditToUser({ aadhaar, phone, hospitalId , action: "viewed profile" });


    res.json(user);
  } catch (err) {
    console.error("❌ Error fetching patient:", err);
    res.status(500).send("Server error");
  }
});

// ✅ Update Patient Medical History
app.put("/update-history", async (req, res) => {
  const { aadhaar, phone, history ,hospitalId } = req.body;

  if (!aadhaar || !phone) {
    return res.status(400).send("Aadhaar and phone are required");
  }

  try {
    const updatedUser = await User.findOneAndUpdate(
      { aadhaar, phone },
      { history },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(404).send("Patient not found");
    }

    // ✅ log the update
    await logAuditToUser({ aadhaar, phone, hospitalId , action: "updated medical history" });

    res.status(200).json(updatedUser);
  } catch (err) {
    console.error("❌ Error updating history:", err);
    res.status(500).send("Server error");
  }
});
// ✅ Doctor Access Patient Data
app.get("/doctor-getUser", async (req, res) => {
  let { aadhaar, phone, doctorId } = req.query;
  try {
    aadhaar = aadhaar ? aadhaar.trim() : "";
    phone = phone ? phone.trim() : "";

    if (!aadhaar || !phone) {
      return res.status(400).send("Aadhaar and phone are required");
    }

    const user = await User.findOne({ aadhaar, phone }).lean();
    if (!user) {
      return res.status(404).send("Patient not found");
    }

    if (user.imagePath) {
      user.imagePath = user.imagePath.replace(/\\/g, "/");
    }

    await logAuditToUser({
      aadhaar,
      phone,
      hospitalId: doctorId, // reuse field
      action: "doctor viewed profile",
    });

    res.json(user);
  } catch (err) {
    console.error("❌ Error fetching patient:", err);
    res.status(500).send("Server error");
  }
});

// ✅ Doctor Update Patient Medical History
app.put("/doctor-update-history", async (req, res) => {
  const { aadhaar, phone, history, doctorId } = req.body;

  if (!aadhaar || !phone) {
    return res.status(400).send("Aadhaar and phone are required");
  }

  try {
    const updatedUser = await User.findOneAndUpdate(
      { aadhaar, phone },
      { history },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(404).send("Patient not found");
    }

    await logAuditToUser({
      aadhaar,
      phone,
      hospitalId: doctorId,
      action: "doctor updated medical history",
    });

    res.status(200).json(updatedUser);
  } catch (err) {
    console.error("❌ Error updating history:", err);
    res.status(500).send("Server error");
  }
});


// ======================= 
// 📱 OTP with Fast2SMS
// =======================

const otpStore = {};

// ✅ Send OTP
app.post("/send-otp", async (req, res) => {
  const { phone } = req.body;

  if (!phone) {
    return res.status(400).json({ success: false, message: "Phone number required" });
  }

  const otp = Math.floor(100000 + Math.random() * 900000);
  otpStore[phone] = otp;

  try {
    const response = await axios.post(
  "https://www.fast2sms.com/dev/bulkV2",
  {},
  {
    headers: {
      authorization: process.env.FAST2SMS_API_KEY,
    },
    params: {
      route: "q",
      message: `Your OTP is ${otp}`,
      language: "english",
      flash: 0,
      numbers: phone,
    },
  }
);

    console.log("✅ Fast2SMS Response:", response.data);
    res.json({ success: true, message: "OTP sent successfully" });

  } catch (err) {
    console.error("❌ Fast2SMS Error:", err.response?.data || err.message);
    res.status(500).json({ success: false, message: "Failed to send OTP" });
  }
});

// ✅ Verify OTP
app.post("/verify-otp", (req, res) => {
  const { phone, otp } = req.body;

  if (!phone || !otp) {
    return res.status(400).json({ success: false, message: "Phone and OTP required" });
  }

  if (otpStore[phone] && otpStore[phone] == otp) {
    delete otpStore[phone];
    return res.json({ success: true, message: "OTP verified successfully" });
  } else {
    return res.status(400).json({ success: false, message: "Invalid OTP" });
  }
});

// ✅ Import AadhaarUser model
const AadhaarUser = require("./models/User"); // adjust path if needed (e.g., ./models/AadhaarUser)

// ✅ Get patient details by email (for WebAuthn integration)
app.get("/getPatientByEmail", async (req, res) => {
  try {
    const { email } = req.query;
    if (!email) {
      return res.status(400).json({ success: false, error: "Email required in query" });
    }

    // 🔍 Search in AadhaarUser collection instead of WebAuthn collection
    const user = await AadhaarUser.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, error: "Patient not found in Aadhaar records" });
    }

    // 🧹 Clean image path for frontend compatibility
    let imagePath = "";
    if (user.imagePath) {
      imagePath = user.imagePath.replace(/\\/g, "/");
    }

    // 🧾 Send only the required fields
    res.json({
      success: true,
      user: {
        fullname: user.fullname || "-",
        email: user.email || "-",
        dob: user.dob || "-",
        phone: user.phone || "-",
        aadhaar: user.aadhaar || "-",
        address: user.address || "-",
        emergency: user.emergency || "-",
        history: user.history || "-",
        imagePath: imagePath || null,
      },
    });

  } catch (err) {
    console.error("❌ Error fetching Aadhaar user by email:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});


// ✅ Link existing user only — no duplicate creation
app.post("/linkUserByEmail", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: "Email required" });

    const user = await User.findOne({ email });
    if (user) {
      console.log(`🔗 Existing user linked for ${email}`);
      return res.json({ success: true, user });
    }

    console.log(`⚠️ No existing Aadhaar record for ${email}`);
    res.json({ success: false, message: "No Aadhaar record found" });
  } catch (err) {
    console.error("❌ Error linking user by email:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});




// Start server (always last)
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});





