# Postman Documentation (VoiceFlow-Ai Server)

- **Base URL:** `http://localhost:5500`
- **Headers (when required):**
  - `Content-Type: application/json`
  - `Authorization: Bearer <jwt>` (only for protected routes)

## Endpoints

### Register a new user

- **Method:** `POST`
- **Path:** `/api/auth/register`
- **Body:**
  ```json
  {
    "name": "string",
    "email": "email@example.com",
    "password": "StrongP@ssw0rd",
    "confirmPassword": "StrongP@ssw0rd",
    "accountType": "individual",
    "organizationName": "Optional - required if accountType is 'organization'"
  }
  ```
- **Validation:**
  - `name`: 2–25 characters
  - `email`: valid email format, unique
  - `password`: 8–64 chars, must include upper, lower, number, and special character
  - `confirmPassword`: must match `password`
  - `accountType`: "individual" or "organization" (defaults to "individual")
  - `organizationName`: 2-100 characters, required when accountType is "organization"
- **Success (201):**
  ```json
  {
    "message": "User registered successfully",
    "token": "<jwt>",
    "user": {
      "id": "<userId>",
      "name": "User Name",
      "email": "email@example.com",
      "accountType": "individual",
      "role": "owner"
    },
    "organization": {
      "id": "<orgId>",
      "name": "User Name's Workspace",
      "type": "individual"
    }
  }
  ```
- **Errors:**
  - `400` when validation fails (response includes `details` array)
  - `409` when email already exists

### Login

- **Method:** `POST`
- **Path:** `/api/auth/login`
- **Body:**
  ```json
  {
    "email": "email@example.com",
    "password": "your-password"
  }
  ```
- **Success (200):**
  ```json
  {
    "token": "<jwt>",
    "user": {
      "id": "<userId>",
      "name": "User Name",
      "email": "email@example.com",
      "accountType": "individual",
      "role": "owner"
    },
    "organization": {
      "id": "<orgId>",
      "name": "User Name's Workspace",
      "type": "individual",
      "plan": {
        "name": "Free",
        "limits": {
          "maxAgents": 1,
          "maxUsers": 1,
          "dailyCallLimit": 10,
          "maxConcurrentCalls": 1
        }
      }
    }
  }
  ```
- **Errors:**
  - `400` when validation fails
  - `401` for invalid credentials

### Get current user (`me`)

- **Method:** `GET`
- **Path:** `/api/auth/me`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "user": {
      "id": "<userId>",
      "name": "User Name",
      "email": "email@example.com",
      "role": "owner"
    }
  }
  ```
- **Errors:** `401` when token is missing/invalid/expired

### Get organization details

- **Method:** `GET`
- **Path:** `/api/organization`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "organization": {
      "id": "<orgId>",
      "name": "Organization Name",

      "type": "team",
      "plan": {
        "name": "Free",
        "limits": { "maxAgents": 1, "maxUsers": 5 }
      },
      "owner": {
        "name": "Owner Name",
        "email": "owner@example.com"
      },
      "createdAt": "2025-12-15T..."
    },
    "members": [
      {
        "id": "<userId>",
        "name": "Member Name",
        "email": "member@example.com",
        "role": "admin",
        "accountType": "organization",
        "createdAt": "2025-12-15T..."
      }
    ],
    "subscription": {
      "status": "trialing",
      "trialEndsAt": "2025-12-29T...",
      "planId": { "name": "Free", "limits": {...} }
    }
  }
  ```
- **Errors:** `404` when organization not found, `401` unauthorized

### Invite member to organization

- **Method:** `POST`
- **Path:** `/api/organization/members/invite`
- **Headers:** `Authorization: Bearer <jwt>`
- **Body:**
  ```json
  {
    "email": "newmember@example.com",
    "role": "member"
  }
  ```
- **Requirements:**
  - User must be owner or admin
  - Organization must be type "team"
  - Must not exceed plan's maxUsers limit
- **Success (200):**
  ```json
  {
    "message": "User added to organization",
    "member": {
      "id": "<userId>",
      "name": "Member Name",
      "email": "member@example.com",
      "role": "member"
    }
  }
  ```
- **Errors:**
  - `403` when user lacks permission
  - `400` when limit reached or organization is individual type
  - `400` when user already in organization

### Remove member from organization

- **Method:** `DELETE`
- **Path:** `/api/organization/members/:memberId`
- **Headers:** `Authorization: Bearer <jwt>`
- **Requirements:**
  - User must be owner or admin
  - Cannot remove owner
  - Cannot remove yourself
- **Success (200):**
  ```json
  {
    "message": "Member removed from organization",
    "removedMember": {
      "id": "<userId>",
      "name": "Member Name",
      "email": "member@example.com"
    }
  }
  ```
- **Errors:**
  - `403` when user lacks permission
  - `400` when trying to remove owner or self
  - `404` when member not found

### Update member role

- **Method:** `PATCH`
- **Path:** `/api/organization/members/:memberId/role`
- **Headers:** `Authorization: Bearer <jwt>`
- **Body:**
  ```json
  {
    "role": "admin"
  }
  ```
- **Requirements:**
  - Only owner can change roles
  - Cannot change owner role
  - Valid roles: "admin" or "member"
- **Success (200):**
  ```json
  {
    "message": "Member role updated",
    "member": {
      "id": "<userId>",
      "name": "Member Name",
      "email": "member@example.com",
      "role": "admin"
    }
  }
  ```
- **Errors:**
  - `403` when user is not owner
  - `400` when trying to change owner role or invalid role

---

## Assistants Endpoints

All assistant endpoints require authentication.

### Create Assistant

- **Method:** `POST`
- **Path:** `/api/assistants`
- **Headers:** `Authorization: Bearer <jwt>`
- **Body:**
  ```json
  {
    "name": "Sales Assistant",
    "systemPrompt": "You are a helpful sales assistant...",
    "firstMessage": "Hello! Welcome to our store. How can I help you today?",
    "model": "chatgpt-4o-latest",
    "temperature": 0.7,
    "maxTokens": 2048,
    "voice": {
      "provider": "11labs",
      "voiceId": "voice-id-here"
    },
    "tools": []
  }
  ```
- **Required Fields:** `name`, `systemPrompt`, `firstMessage`
- **Success (201):**
  ```json
  {
    "success": true,
    "data": {
      "_id": "<assistantId>",
      "vapiId": "<vapiAssistantId>",
      "name": "Sales Assistant",
      "orgId": "<orgId>",
      "model": "chatgpt-4o-latest",
      "systemPrompt": "You are a helpful sales assistant...",
      "firstMessage": "Hello! Welcome to our store.",
      "voice": { "provider": "11labs", "voiceId": "voice-id" },
      "temperature": 0.7,
      "maxTokens": 2048,
      "tools": [],
      "createdAt": "2025-12-27T...",
      "updatedAt": "2025-12-27T..."
    }
  }
  ```
- **Note:** If VAPI API key is configured, the assistant is also created in VAPI and `vapiId` is returned.

### Get All Assistants

- **Method:** `GET`
- **Path:** `/api/assistants`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "success": true,
    "count": 2,
    "data": [
      {
        "_id": "<assistantId>",
        "vapiId": "<vapiAssistantId>",
        "name": "Sales Assistant",
        "orgId": "<orgId>",
        "model": "chatgpt-4o-latest",
        "systemPrompt": "...",
        "firstMessage": "...",
        "temperature": 0.7,
        "maxTokens": 2048,
        "createdAt": "2025-12-27T...",
        "updatedAt": "2025-12-27T..."
      }
    ]
  }
  ```

### Get Assistant by ID

- **Method:** `GET`
- **Path:** `/api/assistants/:id`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "success": true,
    "data": { ... }
  }
  ```
- **Errors:** `404` when assistant not found

### Update Assistant

- **Method:** `PUT`
- **Path:** `/api/assistants/:id`
- **Headers:** `Authorization: Bearer <jwt>`
- **Body:** (any fields to update)
  ```json
  {
    "name": "Updated Name",
    "systemPrompt": "Updated prompt...",
    "temperature": 0.8
  }
  ```
- **Success (200):**
  ```json
  {
    "success": true,
    "data": { ... }
  }
  ```
- **Note:** If assistant is synced with VAPI, it will be updated there as well.

### Delete Assistant

- **Method:** `DELETE`
- **Path:** `/api/assistants/:id`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "success": true,
    "data": {}
  }
  ```
- **Note:** If assistant is synced with VAPI, it will be deleted from there as well.

---

## Call Logs Endpoints

All call log endpoints require authentication. Calls are fetched from VAPI and filtered to only show calls belonging to the user's organization.

### Get All Calls

- **Method:** `GET`
- **Path:** `/api/calls`
- **Headers:** `Authorization: Bearer <jwt>`
- **Query Parameters:**
  - `assistantId` (optional) - Filter by assistant (can be local `_id` or VAPI `vapiId`)
  - `limit` (optional) - Limit number of results
- **Success (200):**
  ```json
  {
    "success": true,
    "count": 10,
    "data": [
      {
        "id": "<vapiCallId>",
        "assistantId": "<vapiAssistantId>",
        "assistantName": "Sales Assistant",
        "localAssistantId": "<localAssistantId>",
        "type": "webCall",
        "status": "ended",
        "endedReason": "customer-ended-call",
        "startedAt": "2025-12-27T10:00:00.000Z",
        "endedAt": "2025-12-27T10:05:30.000Z",
        "cost": 0.0234,
        "costBreakdown": {
          "llm": 0.015,
          "tts": 0.005,
          "stt": 0.0034,
          "total": 0.0234
        },
        "customer": {
          "number": "+1234567890",
          "name": "John Doe"
        },
        "createdAt": "2025-12-27T10:00:00.000Z"
      }
    ]
  }
  ```
- **Call Types:** `webCall`, `inboundPhoneCall`, `outboundPhoneCall`
- **Call Statuses:** `queued`, `ringing`, `in-progress`, `forwarding`, `ended`

### Get Call by ID

- **Method:** `GET`
- **Path:** `/api/calls/:id`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "success": true,
    "data": {
      "id": "<vapiCallId>",
      "assistantId": "<vapiAssistantId>",
      "assistantName": "Sales Assistant",
      "localAssistantId": "<localAssistantId>",
      "type": "webCall",
      "status": "ended",
      "endedReason": "customer-ended-call",
      "transcript": "Full call transcript as text...",
      "recordingUrl": "https://...",
      "artifact": {
        "messages": [
          {
            "role": "assistant",
            "message": "Hello! How can I help you?",
            "secondsFromStart": 0
          },
          {
            "role": "user",
            "message": "I have a question about pricing.",
            "secondsFromStart": 3.5
          }
        ],
        "transcript": "...",
        "recordingUrl": "https://..."
      },
      "cost": 0.0234,
      "costBreakdown": { ... },
      "startedAt": "...",
      "endedAt": "...",
      "createdAt": "..."
    }
  }
  ```
- **Errors:** `404` when call not found or doesn't belong to organization

---

## Payment Endpoints

Payment processing is handled via Kashier. All protected routes require authentication.

### Get Available Plans

- **Method:** `GET`
- **Path:** `/api/payment/plans`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "success": true,
    "data": [
      {
        "_id": "<planId>",
        "name": "Pro",
        "code": "pro",
        "priceMonthly": 49,
        "description": "Professional plan",
        "limits": {
          "maxAgents": 10,
          "maxUsers": 25,
          "dailyCallLimit": 500,
          "maxConcurrentCalls": 10
        },
        "features": ["Feature 1", "Feature 2"],
        "isActive": true
      }
    ]
  }
  ```

### Create Payment Session

- **Method:** `POST`
- **Path:** `/api/payment/create-session`
- **Headers:** `Authorization: Bearer <jwt>`
- **Body:**
  ```json
  {
    "planId": "<planId>",
    "billingCycle": "monthly"
  }
  ```
- **billingCycle:** `monthly` or `yearly`
- **Success (200):**
  ```json
  {
    "success": true,
    "paymentUrl": "https://payments.kashier.io/?merchantId=...",
    "orderId": "VF-ORG123-1703712000000-A1B2C3",
    "amount": 49,
    "currency": "EGP"
  }
  ```
- **Note:** Redirect the user to `paymentUrl` to complete payment.

### Get Payment Session Status

- **Method:** `GET`
- **Path:** `/api/payment/session/:sessionId`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "success": true,
    "data": {
      "_id": "<paymentId>",
      "orderId": "VF-...",
      "status": "completed",
      "amount": 49,
      "currency": "EGP",
      "plan": { ... },
      "createdAt": "..."
    }
  }
  ```
- **Payment Statuses:** `pending`, `completed`, `failed`, `refunded`

### Verify Payment (Callback)

- **Method:** `GET`
- **Path:** `/api/payment/verify/:orderId`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "success": true,
    "message": "Payment verified",
    "data": {
      "orderId": "...",
      "status": "completed",
      "plan": { ... }
    }
  }
  ```

### Get Payment History

- **Method:** `GET`
- **Path:** `/api/payment/history`
- **Headers:** `Authorization: Bearer <jwt>`
- **Success (200):**
  ```json
  {
    "success": true,
    "data": [
      {
        "_id": "<paymentId>",
        "orderId": "VF-...",
        "status": "completed",
        "amount": 49,
        "currency": "EGP",
        "plan": { "name": "Pro", ... },
        "createdAt": "2025-12-27T..."
      }
    ]
  }
  ```

### Webhook (Kashier Callback)

- **Method:** `POST`
- **Path:** `/api/payment/webhook`
- **Note:** This is called by Kashier's servers to notify of payment status changes. No authentication required but webhook signature is verified.

---

## Error Format

All errors go through the centralized handler:

```json
{
  "status": 400,
  "message": "Validation failed",
  "details": ["password is required"]
}
```

## Admin Endpoints (System Admin Only)

All admin endpoints require system admin authentication (`globalRole: "system_admin"`). Rate limiting applies.

### List Users

- **Method:** `GET`
- **Path:** `/api/admin/users`
- **Headers:** `Authorization: Bearer <system_admin_jwt>`
- **Query Parameters:**
  - `page` (default: 1)
  - `limit` (default: 20, max: 100)
  - `search` (optional, searches by email)
- **Success (200):**
  ```json
  {
    "users": [...],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 150,
      "pages": 8
    }
  }
  ```

### Set User Global Role

- **Method:** `PATCH`
- **Path:** `/api/admin/users/:id/global-role`
- **Headers:** `Authorization: Bearer <system_admin_jwt>`
- **Body:**
  ```json
  {
    "globalRole": "system_admin"
  }
  ```
- **Success (200):**
  ```json
  {
    "message": "Global role updated successfully",
    "user": {
      "id": "<userId>",
      "email": "user@example.com",
      "globalRole": "system_admin"
    }
  }
  ```
- **Errors:**
  - `400` when trying to remove last system admin
  - `404` when user not found

### List Organizations

- **Method:** `GET`
- **Path:** `/api/admin/orgs`
- **Headers:** `Authorization: Bearer <system_admin_jwt>`
- **Query Parameters:** Same as List Users (searches by name)
- **Success (200):**
  ```json
  {
    "organizations": [...],
    "pagination": {...}
  }
  ```

### Change Organization Plan

- **Method:** `PATCH`
- **Path:** `/api/admin/orgs/:id/plan`
- **Headers:** `Authorization: Bearer <system_admin_jwt>`
- **Body:**
  ```json
  {
    "planId": "<planId>"
  }
  ```
- **Success (200):**
  ```json
  {
    "message": "Organization plan updated successfully",
    "organization": {
      "id": "<orgId>",
      "name": "Org Name",
      "currentPlanId": "<planId>"
    }
  }
  ```

### Create Plan

- **Method:** `POST`
- **Path:** `/api/admin/plans`
- **Headers:** `Authorization: Bearer <system_admin_jwt>`
- **Body:**
  ```json
  {
    "name": "Enterprise Plan",
    "code": "enterprise",
    "priceMonthly": 299,
    "description": "Enterprise plan with advanced features",
    "limits": {
      "maxAgents": 100,
      "maxUsers": 500,
      "dailyCallLimit": 10000,
      "maxConcurrentCalls": 50
    },
    "features": ["Feature 1", "Feature 2"],
    "isActive": true
  }
  ```

### Update Plan

- **Method:** `PATCH`
- **Path:** `/api/admin/plans/:id`
- **Headers:** `Authorization: Bearer <system_admin_jwt>`
- **Body:** (at least one field required)
  ```json
  {
    "priceMonthly": 349,
    "limits": {
      "maxAgents": 150
    }
  }
  ```

### Activate/Deactivate Plan

- **Method:** `POST`
- **Path:** `/api/admin/plans/:id/activate` or `/api/admin/plans/:id/deactivate`
- **Headers:** `Authorization: Bearer <system_admin_jwt>`

### View Audit Logs

- **Method:** `GET`
- **Path:** `/api/admin/audit-logs`
- **Headers:** `Authorization: Bearer <system_admin_jwt>`
- **Query Parameters:**
  - `page`, `limit` (pagination)
  - `actorUserId` (filter by actor)
  - `action` (filter by action, partial match)
  - `targetType` (filter by target type)
  - `startDate`, `endDate` (ISO date strings)
- **Success (200):**
  ```json
  {
    "logs": [
      {
        "action": "ADMIN_SET_GLOBAL_ROLE",
        "targetType": "User",
        "targetId": "<userId>",
        "metadata": {...},
        "result": "success",
        "createdAt": "2024-01-15T10:30:00.000Z"
      }
    ],
    "pagination": {...}
  }
  ```

### Start Impersonation

- **Method:** `POST`
- **Path:** `/api/admin/impersonate/:userId`
- **Headers:** `Authorization: Bearer <system_admin_jwt>`
- **Success (200):**
  ```json
  {
    "message": "Impersonation started",
    "token": "<impersonation_jwt>",
    "expiresIn": "10m",
    "targetUser": {
      "id": "<userId>",
      "name": "User Name",
      "email": "user@example.com",
      "role": "member"
    }
  }
  ```
- **Note:** Use the returned token for subsequent requests. Token expires in 10 minutes.

### Stop Impersonation

- **Method:** `POST`
- **Path:** `/api/admin/impersonate/stop`
- **Headers:** `Authorization: Bearer <impersonation_jwt>`
- **Note:** Optional endpoint, mainly for logging. Frontend can simply delete the token.

## Notes

- Tokens expire after 1 hour (`expiresIn: "1h"`).
- Impersonation tokens expire after 10 minutes.
- Store the JWT securely (HttpOnly cookie or in-memory store) and send it on every request to protected routes.
- Use Postman environments to store `{{baseUrl}}` and `{{token}}` for faster testing.
- Admin endpoints are rate-limited: 100 requests/hour (general), 10 requests/15 minutes (sensitive actions).
- All admin actions are logged in audit logs.
