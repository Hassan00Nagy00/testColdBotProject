const sendEmail = require("../utils/mailer");
const Otp = require("../Models/Otp");

// Generate a random 6-digit OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const sendOTP = async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: "Email is required" });
  }

  try {
    const otp = generateOTP();

    // Save OTP to database (upsert if email already exists to avoid clutter, or just let Mongoose handle it with createdAt expire)
    // Actually, good practice to remove old OTPs for this email first or just create a new one.
    // The model has 'expires' so they will clean up auto, but let's delete any existing one for this email to be clean.
    await Otp.deleteMany({ email });

    const newOtp = new Otp({ email, otp });
    await newOtp.save();

    const subject = "Your Verification Code";
    const text = `Your OTP is ${otp}. It is valid for 5 minutes.`;
    const html = `<p>Your OTP is <b>${otp}</b>. It is valid for 5 minutes.</p>`;

    await sendEmail(email, subject, text, html);

    res.status(200).json({ message: "OTP sent successfully" });
  } catch (error) {
    console.error("Error sending OTP:", error);
    res
      .status(500)
      .json({ message: "Failed to send OTP", error: error.message });
  }
};

const verifyOTP = async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ message: "Email and OTP are required" });
  }

  try {
    const record = await Otp.findOne({ email, otp });

    if (!record) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // OTP verified, delete it so it can't be reused
    await Otp.deleteOne({ _id: record._id });

    res.status(200).json({ message: "OTP verified successfully" });
  } catch (error) {
    console.error("Error verifying OTP:", error);
    res
      .status(500)
      .json({ message: "Failed to verify OTP", error: error.message });
  }
};

const sendPaymentConfirmation = async (req, res) => {
  const { email, amount, currency, transactionId, planName } = req.body;

  if (!email || !amount || !transactionId) {
    return res
      .status(400)
      .json({ message: "Missing required payment details" });
  }

  try {
    const subject = "Payment Confirmation";
    const text = `Thank you for your payment of ${amount} ${
      currency || "USD"
    }. Transaction ID: ${transactionId}. Plan: ${planName || "N/A"}`;
    const html = `
      <h1>Payment Confirmation</h1>
      <p>Thank you for your payment!</p>
      <ul>
        <li><b>Amount:</b> ${amount} ${currency || "USD"}</li>
        <li><b>Transaction ID:</b> ${transactionId}</li>
        <li><b>Plan:</b> ${planName || "N/A"}</li>
      </ul>
      <p>We appreciate your business.</p>
    `;

    await sendEmail(email, subject, text, html);

    res.status(200).json({ message: "Payment confirmation email sent" });
  } catch (error) {
    console.error("Error sending payment confirmation:", error);
    res
      .status(500)
      .json({
        message: "Failed to send payment confirmation",
        error: error.message,
      });
  }
};

module.exports = {
  sendOTP,
  verifyOTP,
  sendPaymentConfirmation,
};
