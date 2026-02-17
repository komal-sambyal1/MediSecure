let aadhaarGlobal = ""; 
let phoneGlobal = "";

/* -------------------------
   UI show/hide helpers
------------------------- */
function showRegister() {
  document.getElementById("main-buttons").style.display = "none";
  document.getElementById("register-form").style.display = "block";
}

function showLogin() {
  document.getElementById("main-buttons").style.display = "none";
  document.getElementById("login-form").style.display = "block";
}

/* -------------------------
   Send OTP (calls backend)
------------------------- */
async function sendOTP(event) {
  if (event) event.preventDefault();

  aadhaarGlobal = document.getElementById("aadhaar").value.trim();
  phoneGlobal = document.getElementById("phone").value.trim();

  if (!aadhaarGlobal || aadhaarGlobal.length !== 12) {
    alert("Enter a valid 12-digit Aadhaar.");
    return;
  }
  if (!phoneGlobal || phoneGlobal.length !== 10) {
    alert("Enter a valid 10-digit phone.");
    return;
  }

  try {
    const res = await fetch("http://localhost:5000/send-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: phoneGlobal }),
    });
    const data = await res.json();

    if (data.success) {
      document.getElementById("register-message").innerText =
        "OTP sent successfully to your phone!";
      document.getElementById("otp-section").style.display = "block";
    } else {
      document.getElementById("register-message").innerText =
        "Failed to send OTP!";
    }
  } catch (err) {
    console.error("Error sending OTP:", err);
    document.getElementById("register-message").innerText =
      "Error sending OTP!";
  }
}

/* -------------------------
   Verify OTP (with redirect to WebAuthn)
------------------------- */
async function verifyOTP() {
  const phone = document.getElementById("phone").value.trim();
  const otp = document.getElementById("otp-input").value.trim();

  if (!otp) {
    alert("Enter the OTP");
    return;
  }

  try {
    const res = await fetch("http://localhost:5000/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, otp }),
    });

    const data = await res.json();

    if (data.success) {
      alert("✅ OTP verified successfully!");

      // ✅ Redirect user to WebAuthn registration system (passkey setup)
      window.location.href = "http://localhost:5173/webauthn-register.html";
    } else {
      alert(data.message || "❌ Invalid OTP. Please try again.");
    }
  } catch (err) {
    console.error("Error verifying OTP:", err);
    alert("Error verifying OTP!");
  }
}

/* -------------------------
   Complete Profile (includes email)
------------------------- */
async function completeProfile(event) {
  if (event) event.preventDefault();

  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const dob = document.getElementById("dob").value;
  const address = document.getElementById("address").value.trim();
  const aadhaar = document.getElementById("aadhaar-complete").value.trim();
  const phone = document.getElementById("phone-complete").value.trim();
  const emergency = document.getElementById("emergency").value.trim();
  const file = document.getElementById("profile-pic").files[0];

  if (!email || !email.includes("@") || !email.includes(".")) {
    alert("Please enter a valid email address");
    return;
  }

  if (!file) {
    alert("Please upload an image");
    return;
  }

  const formData = new FormData();
  formData.append("fullname", name);
  formData.append("email", email);
  formData.append("dob", dob);
  formData.append("address", address);
  formData.append("aadhaar", aadhaar);
  formData.append("phone", phone);
  formData.append("emergency", emergency);
  formData.append("image", file);

  try {
    const res = await fetch("http://localhost:5000/save-profile", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();

    if (data.success) {
      alert("✅ Successfully Registered!");
      window.location.href = "user.html";

      //document.getElementById("profile-form").style.display = "none";
      //document.getElementById("main-buttons").style.display = "block";
    } else {
      alert("❌ Failed to save profile: " + (data.message || "unknown"));
    }
  } catch (err) {
    console.error("Error saving profile:", err);
    alert("Error saving profile!");
  }
}

/* -------------------------
   Login (Aadhaar + Phone)
------------------------- */
async function loginUser(event) {
  if (event) event.preventDefault();

  const aadhaar = document.getElementById("login-aadhaar").value.trim();
  const phone = document.getElementById("login-phone").value.trim();

  try {
    const res = await fetch(
      `http://localhost:5000/getUser?aadhaar=${encodeURIComponent(aadhaar)}&phone=${encodeURIComponent(phone)}`
    );
    if (!res.ok) {
      alert("❌ Not registered or invalid credentials.");
      return;
    }

    const user = await res.json();

    const logsHTML =
      Array.isArray(user.auditLogs) && user.auditLogs.length
        ? `<h3 style="margin-top:20px;">Audit Logs</h3>
          <table style="width:100%; border-collapse:collapse; margin-top:10px; font-size:0.95rem;">
            <thead>
              <tr style="background:#f0e9fb;">
                <th style="padding:8px; border-bottom:2px solid #ccc;">Hospital ID</th>
                <th style="padding:8px; border-bottom:2px solid #ccc;">Action</th>
                <th style="padding:8px; border-bottom:2px solid #ccc;">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              ${user.auditLogs
                .map(
                  (log) => `<tr>
                <td style="padding:8px; border-bottom:1px solid #eee;">${log.hospitalId || ""}</td>
                <td style="padding:8px; border-bottom:1px solid #eee;">${log.action || ""}</td>
                <td style="padding:8px; border-bottom:1px solid #eee;">${
                  log.timestamp ? new Date(log.timestamp).toLocaleString() : ""
                }</td>
              </tr>`
                )
                .join("")}
            </tbody>
          </table>`
        : "<p><em>No audit logs yet.</em></p>";

    const profilePage = `
      <div class="container">
        <h2>User Profile</h2>
        <p><strong>Name:</strong> ${user.fullname || ""}</p>
        <p><strong>Email:</strong> ${user.email || ""}</p>
        <p><strong>DOB:</strong> ${user.dob || ""}</p>
        <p><strong>Address:</strong> ${user.address || ""}</p>
        <p><strong>Aadhaar:</strong> ${user.aadhaar || ""}</p>
        <p><strong>Phone:</strong> ${user.phone || ""}</p>
        ${user.imagePath ? `<img src="http://localhost:5000/${user.imagePath}" width="150" alt="profile"/>` : ""}
        <h3>Medical History</h3>
        <p>${user.history && user.history.trim() !== "" ? user.history : "<em>No history recorded</em>"}</p>
        ${logsHTML}
      </div>`;

    document.body.innerHTML = profilePage;
  } catch (err) {
    console.error("Error during login:", err);
    alert("Error during login!");
  }
}

/* -------------------------
   Remove old standalone Passkey buttons
------------------------- */
function registerWithWebAuthn() {
  alert("⚠️ Use Aadhaar + OTP flow for Passkey registration.");
}

function loginWithWebAuthn() {
  window.location.href = `http://localhost:5173/`;
}

/* End of script.js */
