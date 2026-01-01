# Super Admin System Documentation

## Overview

This document describes the super admin (system admin) system that extends the multi-tenant SaaS backend with platform-wide administrative capabilities.

## Architecture

### Models

#### User Model (Updated)

- Added `globalRole` field:
  - Enum: `["user", "system_admin"]`
  - Default: `"user"`
  - Separate from `role` (organization role)

#### AuditLog Model (New)

- Tracks all sensitive administrative actions
- Fields: `actorUserId`, `actorOrgId`, `action`, `targetType`, `targetId`, `requestId`, `ip`, `userAgent`, `metadata`, `result`, `createdAt`
- Indexes for efficient querying

### Middleware

1. **systemAdminMiddleware**: Verifies system admin access (always checks DB, not just JWT)
2. **auditMiddleware**: Provides audit logging helpers with sanitization
3. **impersonationMiddleware**: Blocks sensitive actions during impersonation
4. **rateLimiter**: Rate limiting for admin and auth endpoints

### Routes

All admin routes are mounted at `/api/admin/*` and require:

- System admin authentication (verified via DB)
- Audit logging
- Rate limiting

## JWT Token Structure

### Standard User Token

```json
{
  "id": "507f1f77bcf86cd799439011",
  "orgId": "507f1f77bcf86cd799439012",
  "role": "owner",
  "globalRole": "user",
  "iat": 1234567890,
  "exp": 1234571490
}
```

### System Admin Token

```json
{
  "id": "507f1f77bcf86cd799439013",
  "orgId": "507f1f77bcf86cd799439012",
  "role": "owner",
  "globalRole": "system_admin",
  "iat": 1234567890,
  "exp": 1234571490
}
```

### Impersonation Token

```json
{
  "userId": "507f1f77bcf86cd799439014",
  "orgId": "507f1f77bcf86cd799439015",
  "role": "member",
  "globalRole": "user",
  "isImpersonated": true,
  "impersonatedBy": "507f1f77bcf86cd799439013",
  "iat": 1234567890,
  "exp": 1234570890
}
```

**Note**: Impersonation tokens expire in 10 minutes.

## API Endpoints

### User Management

#### GET /api/admin/users

List all users with pagination and search.

**Query Parameters:**

- `page` (default: 1)
- `limit` (default: 20, max: 100)
- `search` (optional, searches by email)

**Response:**

```json
{
  "users": [
    {
      "_id": "507f1f77bcf86cd799439011",
      "name": "John Doe",
      "email": "john@example.com",
      "role": "owner",
      "globalRole": "user",
      "orgId": {
        "_id": "507f1f77bcf86cd799439012",
        "name": "Acme Corp"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "pages": 8
  }
}
```

#### PATCH /api/admin/users/:id/global-role

Set global role for a user.

**Request Body:**

```json
{
  "globalRole": "system_admin"
}
```

**Response:**

```json
{
  "message": "Global role updated successfully",
  "user": {
    "id": "507f1f77bcf86cd799439011",
    "email": "john@example.com",
    "globalRole": "system_admin"
  }
}
```

**Security**: Prevents self-demotion if user is the last system admin.

### Organization Management

#### GET /api/admin/orgs

List all organizations with pagination and search.

**Query Parameters:**

- `page` (default: 1)
- `limit` (default: 20, max: 100)
- `search` (optional, searches by name)

**Response:**

```json
{
  "organizations": [
    {
      "_id": "507f1f77bcf86cd799439012",
      "name": "Acme Corp",
      "type": "team",
      "currentPlanId": {
        "_id": "507f1f77bcf86cd799439016",
        "name": "Pro Plan",
        "code": "pro",
        "priceMonthly": 99
      },
      "ownerId": {
        "_id": "507f1f77bcf86cd799439011",
        "name": "John Doe",
        "email": "john@example.com"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 50,
    "pages": 3
  }
}
```

#### PATCH /api/admin/orgs/:id/plan

Change organization's plan.

**Request Body:**

```json
{
  "planId": "507f1f77bcf86cd799439016"
}
```

**Response:**

```json
{
  "message": "Organization plan updated successfully",
  "organization": {
    "id": "507f1f77bcf86cd799439012",
    "name": "Acme Corp",
    "currentPlanId": "507f1f77bcf86cd799439016"
  }
}
```

### Plan Management

#### POST /api/admin/plans

Create a new plan.

**Request Body:**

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
  "features": [
    "100 AI Agents",
    "Unlimited calls",
    "Advanced analytics",
    "Priority support"
  ],
  "isActive": true
}
```

#### PATCH /api/admin/plans/:id

Update a plan.

**Request Body:** (at least one field required)

```json
{
  "priceMonthly": 349,
  "limits": {
    "maxAgents": 150
  }
}
```

#### POST /api/admin/plans/:id/activate

Activate a plan.

#### POST /api/admin/plans/:id/deactivate

Deactivate a plan.

### Audit Logs

#### GET /api/admin/audit-logs

Get audit logs with filters.

**Query Parameters:**

- `page` (default: 1)
- `limit` (default: 20, max: 100)
- `actorUserId` (optional)
- `action` (optional, partial match)
- `targetType` (optional)
- `startDate` (ISO date string)
- `endDate` (ISO date string, must be after startDate)

**Response:**

```json
{
  "logs": [
    {
      "_id": "507f1f77bcf86cd799439020",
      "actorUserId": {
        "_id": "507f1f77bcf86cd799439013",
        "name": "Admin User",
        "email": "admin@example.com"
      },
      "actorOrgId": null,
      "action": "ADMIN_SET_GLOBAL_ROLE",
      "targetType": "User",
      "targetId": "507f1f77bcf86cd799439011",
      "requestId": "550e8400-e29b-41d4-a716-446655440000",
      "ip": "192.168.1.1",
      "userAgent": "Mozilla/5.0...",
      "metadata": {
        "userId": "507f1f77bcf86cd799439011",
        "oldRole": "user",
        "newRole": "system_admin",
        "targetEmail": "john@example.com"
      },
      "result": "success",
      "createdAt": "2024-01-15T10:30:00.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1000,
    "pages": 50
  }
}
```

### Impersonation

#### POST /api/admin/impersonate/:userId

Start impersonating a user.

**Response:**

```json
{
  "message": "Impersonation started",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresIn": "10m",
  "targetUser": {
    "id": "507f1f77bcf86cd799439014",
    "name": "Jane Doe",
    "email": "jane@example.com",
    "role": "member"
  }
}
```

**Security**: Token expires in 10 minutes. Use this token in Authorization header for subsequent requests.

#### POST /api/admin/impersonate/stop

Stop impersonation (optional, mainly for logging).

## Audit Log Actions

Common audit log action types:

- `ADMIN_SET_GLOBAL_ROLE` - System admin changed user's global role
- `ADMIN_CHANGE_ORG_PLAN` - System admin changed organization's plan
- `ADMIN_CREATE_PLAN` - System admin created a new plan
- `ADMIN_UPDATE_PLAN` - System admin updated a plan
- `ADMIN_ACTIVATE_PLAN` - System admin activated a plan
- `ADMIN_DEACTIVATE_PLAN` - System admin deactivated a plan
- `ADMIN_LIST_USERS` - System admin viewed user list
- `ADMIN_LIST_ORGS` - System admin viewed organization list
- `ADMIN_VIEW_AUDIT_LOGS` - System admin viewed audit logs
- `ADMIN_IMPERSONATE_START` - System admin started impersonation
- `ADMIN_IMPERSONATE_STOP` - System admin stopped impersonation

## Example Audit Log Entry

```json
{
  "_id": "507f1f77bcf86cd799439020",
  "actorUserId": "507f1f77bcf86cd799439013",
  "actorOrgId": null,
  "action": "ADMIN_SET_GLOBAL_ROLE",
  "targetType": "User",
  "targetId": "507f1f77bcf86cd799439011",
  "requestId": "550e8400-e29b-41d4-a716-446655440000",
  "ip": "192.168.1.1",
  "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
  "metadata": {
    "userId": "507f1f77bcf86cd799439011",
    "oldRole": "user",
    "newRole": "system_admin",
    "targetEmail": "john@example.com"
  },
  "result": "success",
  "createdAt": "2024-01-15T10:30:00.000Z"
}
```

## Security Features

1. **Hardcoded System Admin**: System admin accounts cannot be created via registration form - they must be created manually via script, database, or existing admin
2. **DB Verification**: System admin middleware always verifies `globalRole` from database, not just JWT
3. **Rate Limiting**:
   - Admin routes: 100 requests/hour
   - Sensitive actions (role changes, impersonation): 10 requests/15 minutes
   - Auth endpoints: 10 requests/15 minutes
4. **Audit Logging**: All admin actions are logged with full context
5. **Impersonation Restrictions**: Sensitive actions blocked during impersonation
6. **Self-Demotion Protection**: Cannot remove system admin role if last admin
7. **Log Sanitization**: Passwords, tokens, and API keys are never logged
8. **Registration Protection**: Registration endpoint explicitly rejects `globalRole` field and always sets it to "user"

## Postman Examples

### 1. Set User Global Role

```
POST http://localhost:5000/api/admin/users/507f1f77bcf86cd799439011/global-role
Authorization: Bearer <system_admin_token>
Content-Type: application/json

{
  "globalRole": "system_admin"
}
```

### 2. Change Organization Plan

```
PATCH http://localhost:5000/api/admin/orgs/507f1f77bcf86cd799439012/plan
Authorization: Bearer <system_admin_token>
Content-Type: application/json

{
  "planId": "507f1f77bcf86cd799439016"
}
```

### 3. Create Plan

```
POST http://localhost:5000/api/admin/plans
Authorization: Bearer <system_admin_token>
Content-Type: application/json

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
  "features": [
    "100 AI Agents",
    "Unlimited calls",
    "Advanced analytics"
  ],
  "isActive": true
}
```

### 4. List Users

```
GET http://localhost:5000/api/admin/users?page=1&limit=20&search=john
Authorization: Bearer <system_admin_token>
```

### 5. Start Impersonation

```
POST http://localhost:5000/api/admin/impersonate/507f1f77bcf86cd799439014
Authorization: Bearer <system_admin_token>
```

### 6. View Audit Logs

```
GET http://localhost:5000/api/admin/audit-logs?page=1&limit=20&action=ADMIN_SET_GLOBAL_ROLE&startDate=2024-01-01T00:00:00Z&endDate=2024-01-31T23:59:59Z
Authorization: Bearer <system_admin_token>
```

## Setup Instructions

### Creating System Admin Accounts

**Important**: System admin accounts cannot be created through the registration form. They must be created manually using one of the following methods:

#### Method 1: Using the Script (Recommended)

```bash
# Using command line arguments
node server/scripts/createSystemAdmin.js admin@example.com SecureP@ss123

# Or using environment variables
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=SecureP@ss123 node server/scripts/createSystemAdmin.js
```

#### Method 2: Via MongoDB Shell

```javascript
// First, ensure the user exists (or create them via registration as regular user)
// Then update their globalRole
db.users.updateOne(
  { email: "admin@example.com" },
  { $set: { globalRole: "system_admin" } }
);
```

#### Method 3: Via Admin API (if you already have a system admin)

```http
PATCH /api/admin/users/:userId/global-role
Authorization: Bearer <existing_system_admin_token>
Content-Type: application/json

{
  "globalRole": "system_admin"
}
```

### Security Protection

- Registration endpoint explicitly rejects `globalRole` field
- Registration always sets `globalRole: "user"` regardless of input
- Only way to create system admin is through:
  - Manual script execution
  - Direct database update
  - Existing system admin using admin API

### Verify Installation

1. Create system admin using one of the methods above
2. Login with system admin account
3. Check JWT contains `globalRole: "system_admin"`
4. Access `/api/admin/users` endpoint to verify admin access

## Notes

- All admin endpoints require `Authorization: Bearer <token>` header
- Rate limiting uses in-memory store (consider Redis for production)
- Audit logs are never deleted (consider archival strategy for production)
- Impersonation tokens expire in 10 minutes for security
- Sensitive actions (password changes, role changes, billing) should use `blockImpersonatedSensitiveActions` middleware
