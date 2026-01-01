# Super Admin System Implementation Summary

## File Tree Diff

### New Files Created

```
server/
├── models/
│   └── auditLog.js                    [NEW] - Audit log model with indexes
├── middleware/
│   ├── auditMiddleware.js             [NEW] - Audit logging helpers
│   ├── impersonationMiddleware.js     [NEW] - Block sensitive actions during impersonation
│   ├── rateLimiter.js                 [NEW] - Rate limiting middleware
│   └── systemAdminMiddleware.js       [NEW] - System admin access control
├── Controllers/
│   └── adminController.js             [NEW] - Admin endpoints logic
├── Routes/
│   └── adminRoutes.js                 [NEW] - Admin routes
├── validators/
│   └── adminValidators.js            [NEW] - Admin request validators
├── ADMIN_SYSTEM.md                    [NEW] - Comprehensive documentation
└── ADMIN_IMPLEMENTATION_SUMMARY.md    [NEW] - This file
```

### Modified Files

```
server/
├── models/
│   └── user.js                        [MODIFIED] - Added globalRole field
├── middleware/
│   ├── authMiddleware.js              [MODIFIED] - Added impersonation token handling
│   └── validateRequest.js              [MODIFIED] - Added query params validation support
├── Controllers/
│   └── authController.js              [MODIFIED] - Added globalRole to JWT, responses, and explicit "user" assignment
├── Routes/
│   └── authRoutes.js                  [MODIFIED] - Added rate limiting
├── validators/
│   └── authValidators.js              [MODIFIED] - Added globalRole forbidden validation
└── index.js                           [MODIFIED] - Mounted admin routes
```

### New Scripts

```
server/
└── scripts/
    └── createSystemAdmin.js           [NEW] - Script to create system admin accounts
```

## Implementation Details

### 1. User Model Extension

- Added `globalRole` field with enum `["user", "system_admin"]`
- Default value: `"user"`
- Separate from organization `role` field

### 2. Audit Log System

- New `AuditLog` model tracks all sensitive actions
- Includes: actor, action, target, request ID, IP, user agent, metadata, result
- Indexes for efficient querying by action, actor, target, and date
- Automatic sanitization prevents log injection and sensitive data exposure

### 3. Authentication Updates

- JWT now includes `globalRole` field
- Login/register responses include `globalRole`
- `/me` endpoint returns `globalRole`

### 4. System Admin Middleware

- Always verifies `globalRole` from database (not just JWT)
- Prevents use of stale tokens if admin role was revoked
- Attaches `req.systemAdmin = true` flag

### 5. Admin Endpoints

#### User Management

- `GET /api/admin/users` - List users (pagination + search)
- `PATCH /api/admin/users/:id/global-role` - Set global role

#### Organization Management

- `GET /api/admin/orgs` - List organizations (pagination + search)
- `PATCH /api/admin/orgs/:id/plan` - Change organization plan

#### Plan Management

- `POST /api/admin/plans` - Create plan
- `PATCH /api/admin/plans/:id` - Update plan
- `POST /api/admin/plans/:id/activate` - Activate plan
- `POST /api/admin/plans/:id/deactivate` - Deactivate plan

#### Audit Logs

- `GET /api/admin/audit-logs` - View audit logs (with filters)

#### Impersonation

- `POST /api/admin/impersonate/:userId` - Start impersonation
- `POST /api/admin/impersonate/stop` - Stop impersonation

### 6. Impersonation System

- Short-lived tokens (10 minutes)
- JWT includes `isImpersonated: true` and `impersonatedBy` fields
- Middleware blocks sensitive actions during impersonation
- All impersonation activity is audited

### 7. Rate Limiting

- Admin routes: 100 requests/hour
- Sensitive actions: 10 requests/15 minutes
- Auth endpoints: 10 requests/15 minutes
- In-memory store (consider Redis for production)

### 8. Security Features

- DB verification for system admin access
- Self-demotion protection (cannot remove last system admin)
- Log sanitization (no passwords/tokens in logs)
- Request ID correlation for audit logs
- IP and user agent tracking

## Example JWT Payloads

### Standard User

```json
{
  "id": "507f1f77bcf86cd799439011",
  "orgId": "507f1f77bcf86cd799439012",
  "role": "owner",
  "globalRole": "user"
}
```

### System Admin

```json
{
  "id": "507f1f77bcf86cd799439013",
  "orgId": "507f1f77bcf86cd799439012",
  "role": "owner",
  "globalRole": "system_admin"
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
  "impersonatedBy": "507f1f77bcf86cd799439013"
}
```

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
```

## Postman Request Examples

### 1. Set Global Role

```http
PATCH /api/admin/users/507f1f77bcf86cd799439011/global-role
Authorization: Bearer <system_admin_token>
Content-Type: application/json

{
  "globalRole": "system_admin"
}
```

### 2. Change Org Plan

```http
PATCH /api/admin/orgs/507f1f77bcf86cd799439012/plan
Authorization: Bearer <system_admin_token>
Content-Type: application/json

{
  "planId": "507f1f77bcf86cd799439016"
}
```

### 3. Create Plan

```http
POST /api/admin/plans
Authorization: Bearer <system_admin_token>
Content-Type: application/json

{
  "name": "Enterprise Plan",
  "code": "enterprise",
  "priceMonthly": 299,
  "description": "Enterprise plan",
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

### 4. List Users

```http
GET /api/admin/users?page=1&limit=20&search=john
Authorization: Bearer <system_admin_token>
```

### 5. Start Impersonation

```http
POST /api/admin/impersonate/507f1f77bcf86cd799439014
Authorization: Bearer <system_admin_token>
```

### 6. View Audit Logs

```http
GET /api/admin/audit-logs?page=1&limit=20&action=ADMIN_SET_GLOBAL_ROLE
Authorization: Bearer <system_admin_token>
```

## Setup Steps

### Creating System Admin Accounts

**Security**: System admin accounts are hardcoded and **cannot be created via registration**. They must be created manually.

#### Option 1: Using the Script (Recommended)

```bash
node server/scripts/createSystemAdmin.js admin@example.com SecureP@ss123
```

#### Option 2: Via MongoDB Shell

```javascript
db.users.updateOne(
  { email: "admin@example.com" },
  { $set: { globalRole: "system_admin" } }
);
```

#### Option 3: Via Admin API (if you already have a system admin)

Use the `PATCH /api/admin/users/:id/global-role` endpoint.

### Security Protection

- Registration validator explicitly forbids `globalRole` field
- Registration controller always sets `globalRole: "user"`
- Only manual methods can create system admin accounts

### Verify Installation

1. Create system admin using one of the methods above
2. Login with system admin account
3. Verify JWT contains `globalRole: "system_admin"`
4. Test `/api/admin/users` endpoint

## Security Considerations

1. **Rate Limiting**: Consider Redis-based rate limiting for production
2. **Audit Log Archival**: Implement archival strategy for old audit logs
3. **Token Refresh**: Consider implementing refresh tokens for better security
4. **IP Whitelisting**: Consider IP whitelisting for admin endpoints in production
5. **2FA**: Consider requiring 2FA for system admin accounts

## Testing Checklist

- [ ] System admin can access all admin endpoints
- [ ] Non-admin users get 403 on admin endpoints
- [ ] Global role changes are audited
- [ ] Self-demotion protection works
- [ ] Impersonation tokens expire after 10 minutes
- [ ] Sensitive actions blocked during impersonation
- [ ] Rate limiting works correctly
- [ ] Audit logs capture all required information
- [ ] Query params validation works
- [ ] JWT includes globalRole in all auth responses

## Notes

- All changes are backward compatible
- Existing organization/member auth remains unchanged
- Minimal changes to existing codebase
- Follows existing code patterns and conventions
