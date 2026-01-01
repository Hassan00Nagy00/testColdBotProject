const express = require("express");
const mongoose = require("mongoose");
const Organization = require("./Models/organization");
const authRouter = require("./Routes/authRoutes");
const organizationRouter = require("./Routes/organizationRoutes");
const cors = require("cors");
require("dotenv").config();
const errorHandler = require("./Middlewares/errorHandler");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
const uploadsRoutes = require("./Routes/uploadsRoutes");
app.use("/api/uploads", uploadsRoutes);

// Connect to MongoDB
mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log("✅✅ MongoDB connected");

    // Drop indexes that are no longer unique
    try {
      await Organization.collection.dropIndex("slug_1");
      console.log("✅ Dropped old slug index");
    } catch (err) {}

    try {
      await Organization.collection.dropIndex("name_1");
      console.log("✅ Dropped old name index (unique constraint removed)");
    } catch (err) {}
  })
  .catch((err) => console.error("🚫🚫 MongoDB connection error:", err));

// Routes
app.use("/api/auth", authRouter);
app.use("/api/organization", organizationRouter);
const emailRouter = require("./Routes/emailRoute");
app.use("/api/email", emailRouter);
const adminRouter = require("./Routes/adminRoutes");
const assistantRoutes = require("./Routes/assistantRoutes");
app.use("/api/admin", adminRouter);
const paymentRouter = require("./Routes/paymentRoutes");
app.use("/api/payment", paymentRouter);
app.use("/api/assistants", assistantRoutes);
const callLogRoutes = require("./Routes/callLogRoutes");
app.use("/api/calls", callLogRoutes);

// Error handling
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`✅ Server is running on port ${PORT} ╰(*°▽°*)╯`);
});
