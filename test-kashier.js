require('dotenv').config();

async function testKashier() {
  const apiKey = process.env.KASHIER_API_KEY;
  const secretKey = process.env.KASHIER_SECRET_KEY;
  const merchantId = process.env.KASHIER_MERCHANT_ID;
  const mode = process.env.KASHIER_MODE;
  
  console.log("=== Kashier Credentials Debug ===");
  console.log("Mode:", mode);
  console.log("Merchant ID:", merchantId);
  console.log("API Key:", apiKey);
  console.log("API Key Length:", apiKey?.length);
  console.log("API Key has quotes:", apiKey?.includes('"'));
  console.log("Secret Key:", secretKey?.substring(0, 20) + "..." + secretKey?.substring(secretKey.length - 10));
  console.log("Secret Key Length:", secretKey?.length);
  console.log("Secret Key has quotes:", secretKey?.includes('"'));
  console.log("");
  
  // Determine API URL
  const apiUrl = mode === "live" 
    ? "https://api.kashier.io/v3/payment/sessions"
    : "https://test-api.kashier.io/v3/payment/sessions";
  
  console.log("API URL:", apiUrl);
  console.log("");
  
  // Test payload
  const payload = {
    expireAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    maxFailureAttempts: 3,
    paymentType: "credit",
    amount: "1.00",
    currency: "EGP",
    order: "TEST-ORDER-" + Date.now(),
    merchantRedirect: "https://example.com/redirect",
    display: "en",
    type: "one-time",
    allowedMethods: "card,wallet",
    merchantId: merchantId,
    failureRedirect: false,
    brandColor: "#6366F1",
    defaultMethod: "card",
    description: "Test Payment",
    manualCapture: false,
    customer: {
      email: "test@example.com",
      reference: "test-user-123"
    },
    saveCard: "optional",
    enable3DS: true,
  };
  
  console.log("=== Making Request ===");
  console.log("Headers:", {
    "Content-Type": "application/json",
    "Authorization": secretKey?.substring(0, 20) + "...",
    "api-key": apiKey
  });
  
  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": secretKey,
        "api-key": apiKey,
      },
      body: JSON.stringify(payload),
    });
    
    const data = await response.json();
    
    console.log("");
    console.log("=== Response ===");
    console.log("Status:", response.status);
    console.log("Response:", JSON.stringify(data, null, 2));
    
    if (response.ok) {
      console.log("\n✅ SUCCESS! Payment session created.");
      console.log("Session URL:", data.sessionUrl);
    } else {
      console.log("\n❌ FAILED! Error from Kashier.");
    }
  } catch (error) {
    console.error("Fetch error:", error.message);
  }
}

testKashier();
