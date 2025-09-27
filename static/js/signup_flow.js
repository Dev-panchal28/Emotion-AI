// ===============================
// Signup Flow Logic (Corrected)
// ===============================

// === Utility: Show Toast Messages ===
function showToast(message, type = "error") {
  let toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;

  const formPanel = document.querySelector(".signup-card") || document.body;
  formPanel.appendChild(toast);

  setTimeout(() => toast.classList.add("show"), 50);
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// === Utility: Loading State for Buttons ===
function setLoading(button, isLoading) {
  if (isLoading) {
    button.dataset.originalText = button.textContent;
    button.textContent = "Processing...";
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText;
    button.disabled = false;
  }
}

// === Step Switch ===
function goToStep(stepId) {
  document.querySelectorAll(".step").forEach((step) => {
    step.classList.remove("active");
    step.style.display = "none";
  });
  const showEl = document.getElementById(stepId);
  if (showEl) {
    showEl.style.display = "block";
    showEl.classList.add("active");
  }
}

// ===============================
// EMAIL FLOW
// ===============================
function sendEmailOTP(event) {
  const email = document.getElementById("emailInput").value.trim();
  const btn = event.target;

  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    showToast("Please enter a valid email address.");
    return;
  }

  setLoading(btn, true);
  fetch("/send_email_otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email })
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.success) {
        document.getElementById("showEmail").textContent = email;
        goToStep("step2");
        document.getElementById("finalEmail").value = email;
        document.getElementById("finalProvider").value = "email";
      } else {
        showToast(data.error || "Failed to send OTP.");
      }
    })
    .finally(() => setLoading(btn, false));
}

function verifyEmailOTP(event) {
  const otp = document.getElementById("emailOtpInput").value.trim();
  const email = document.getElementById("finalEmail").value;
  const btn = event.target;

  if (!otp || otp.length < 4) {
    showToast("Please enter the correct OTP.");
    return;
  }

  setLoading(btn, true);
  fetch("/verify_email_otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, otp })
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.success) {
        goToStep("step4");
      } else {
        showToast(data.error || "Invalid OTP.");
      }
    })
    .finally(() => setLoading(btn, false));
}

function backToStep1() {
  goToStep("step1");
}

// ===============================
// PHONE FLOW
// ===============================
function sendPhoneOTP(event) {
  const phone = document.getElementById("phoneInput").value.trim();
  const btn = event.target;

  if (!/^\d{10}$/.test(phone)) {
    showToast("Please enter a valid 10-digit phone number.");
    return;
  }

  setLoading(btn, true);
  fetch("/send_phone_otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone })
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.success) {
        goToStep("step3");
        document.getElementById("showPhone").textContent = phone;
        document.getElementById("finalPhone").value = phone;
        document.getElementById("finalProvider").value = "phone";
      } else {
        showToast(data.error || "Failed to send OTP.");
      }
    })
    .finally(() => setLoading(btn, false));
}

function verifyPhoneOTP(event) {
  const otp = document.getElementById("phoneOtpInput").value.trim();
  const phone = document.getElementById("finalPhone").value;
  const btn = event.target;

  if (!otp || otp.length < 4) {
    showToast("Please enter the correct OTP.");
    return;
  }

  setLoading(btn, true);
  fetch("/verify_phone_otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone, otp })
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.success) {
        goToStep("step4");
      } else {
        showToast(data.error || "Invalid OTP.");
      }
    })
    .finally(() => setLoading(btn, false));
}

// ===============================
// GOOGLE LOGIN FLOW
// ===============================
function googleSignupDirect() {
  document.getElementById("finalProvider").value = "google";
  showToast("Redirecting to Google login...", "info");
  setTimeout(() => (window.location.href = "/google_login"), 800);
}

// ===============================
// FINAL SUBMISSION
// ===============================
function submitFinalDetails(event) {
  event.preventDefault();
  const username = document.getElementById("username").value.trim();
  const nickname = document.getElementById("nickname").value.trim();
  const password = document.getElementById("password").value.trim();
  const provider = document.getElementById("finalProvider").value;
  const email = document.getElementById("finalEmail").value;
  const phone = document.getElementById("finalPhone").value;

  if (!username || !password) {
    showToast("Please fill in required fields (username & password).");
    return;
  }

  fetch("/complete_signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, nickname, password, provider, email, phone })
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.success) {
        showToast("Signup successful!", "success");
        setTimeout(() => (window.location.href = "/login"), 1000);
      } else {
        showToast(data.error || "Signup failed.");
      }
    });
}

// Attach handler to final form
document.getElementById("step4")?.addEventListener("submit", submitFinalDetails);
