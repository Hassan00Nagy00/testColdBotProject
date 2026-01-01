# Kashier Payment Integration

This document describes the Kashier payment gateway integration for VoiceFlow-Ai.

## Overview

The integration uses Kashier's Payment Sessions API to create secure payment sessions for subscription purchases.

## Configuration

### Environment Variables

Add the following to your `.env` file:

```env
# Client URL (for redirects)
CLIENT_URL=http://localhost:5173
SERVER_URL=http://localhost:5500

# Kashier Payment Gateway
KASHIER_MERCHANT_ID=MID-XXXX-XXX
KASHIER_API_KEY=your-api-key
KASHIER_SECRET_KEY=your-secret-key
KASHIER_MODE=test  # or 'live' for production
KASHIER_CURRENCY=EGP
KASHIER_BRAND_COLOR=#6366F1
```

Get your credentials from the [Kashier Dashboard](https://merchant.kashier.io).

## API Endpoints

### Server Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/api/payment/webhook` | Kashier webhook handler | No |
| POST | `/api/payment/create-session` | Create a payment session | Yes |
| GET | `/api/payment/session/:sessionId` | Get payment session status | Yes |
| GET | `/api/payment/verify/:orderId` | Verify payment by order ID | Yes |
| GET | `/api/payment/history` | Get payment history | Yes |
| GET | `/api/payment/plans` | Get available plans | Yes |

### Create Payment Session

**Request:**
```json
POST /api/payment/create-session
{
  "planId": "plan_mongodb_id",
  "billingPeriod": "monthly" // or "yearly"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Payment session created successfully",
  "data": {
    "sessionId": "kashier_session_id",
    "sessionUrl": "https://payments.kashier.io/session/xxx",
    "orderId": "ORD-XXX-XXX",
    "amount": 99.00,
    "currency": "EGP",
    "expiresAt": "2024-01-01T00:00:00.000Z",
    "paymentId": "payment_mongodb_id"
  }
}
```

### Webhook Handler

The webhook endpoint receives notifications from Kashier when payment status changes:

- **SUCCESS/CAPTURED**: Payment successful, subscription activated
- **FAILED/DECLINED**: Payment failed
- **EXPIRED**: Payment session expired

## Client Pages

### Pricing Page (`/pricing`)

Displays available plans with:
- Monthly/Yearly billing toggle (20% discount for yearly)
- Plan features and limits
- One-click payment initiation

### Payment Callback (`/payment/callback`)

Handles post-payment redirect with:
- Payment verification polling
- Success/failure/pending states
- Navigation to dashboard or retry

## Flow

1. User visits `/pricing` and selects a plan
2. Client calls `POST /api/payment/create-session`
3. Server creates a Kashier session and returns `sessionUrl`
4. User is redirected to Kashier payment page
5. After payment, user is redirected to `/payment/callback`
6. Client polls for payment status
7. Kashier sends webhook to `/api/payment/webhook`
8. Server updates payment status and activates subscription

## Database Models

### Payment Schema

```javascript
{
  orgId: ObjectId,          // Organization reference
  userId: ObjectId,         // User who initiated payment
  planId: ObjectId,         // Plan being purchased
  sessionId: String,        // Kashier session ID
  orderId: String,          // Unique order identifier
  amount: Number,           // Payment amount
  currency: String,         // Currency (default: EGP)
  status: String,           // pending, success, failed, expired, refunded
  paymentMethod: String,    // card, wallet, bank_installments, fawry
  kashierResponse: Mixed,   // Raw Kashier response
  failureReason: String,    // Reason for failure
  refundedAmount: Number,   // Amount refunded
  metaData: Mixed           // Additional metadata
}
```

## Testing

1. Use `KASHIER_MODE=test` in your `.env`
2. Use Kashier test cards:
   - Success: `4000000000000002`
   - Failure: `4000000000000036`
3. Verify webhook is accessible (use ngrok for local testing)

## Production Checklist

- [ ] Set `KASHIER_MODE=live`
- [ ] Update `CLIENT_URL` and `SERVER_URL` to production URLs
- [ ] Use live Kashier API credentials
- [ ] Ensure webhook URL is accessible from Kashier servers
- [ ] Set up SSL certificate for webhook endpoint
- [ ] Configure proper CORS settings
