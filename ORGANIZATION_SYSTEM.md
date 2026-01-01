# Authentication & Organization System

## Overview

The system supports both **individual** and **organization** accounts. Every user must belong to an organization (even individuals get their own auto-created workspace).

## Account Types

### 1. Individual Account

- Single user workspace
- Automatically creates a personal organization on signup
- User is the owner of their workspace
- Organization type: `individual`
- Can later be converted to team organization

### 2. Organization Account

- Multi-user team workspace
- Created during signup with organization name
- First user becomes the owner
- Organization type: `team`
- Can have multiple members based on plan limits

## Registration Flow

### Individual Registration

```json
POST /api/auth/register
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "SecurePass123!",
  "confirmPassword": "SecurePass123!",
  "accountType": "individual"
}
```

**Result:**

- Creates user with `accountType: "individual"`
- Creates organization named "John Doe's Workspace" with `type: "individual"`
- User assigned as owner with `role: "owner"`
- Creates free plan subscription with 14-day trial

### Organization Registration

```json
POST /api/auth/register
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "SecurePass123!",
  "confirmPassword": "SecurePass123!",
  "accountType": "organization",
  "organizationName": "Acme Inc"
}
```

**Result:**

- Creates user with `accountType: "organization"`
- Creates organization named "Acme Inc" with `type: "team"`
- User assigned as owner with `role: "owner"`
- Creates free plan subscription with 14-day trial

## User Roles

- **owner**: Full control, cannot be removed, can transfer ownership
- **admin**: Can invite/remove members, manage settings
- **member**: Basic access, no admin privileges

## Organization Management

### Get Organization Details

```
GET /api/organization
Authorization: Bearer <token>
```

Returns organization info, members list, and subscription details.

### Invite Member (Team organizations only)

```json
POST /api/organization/members/invite
Authorization: Bearer <token>
{
  "email": "newmember@example.com",
  "role": "member"
}
```

**Requirements:**

- Current user must be owner or admin
- Organization must be type "team"
- Must not exceed plan's `maxUsers` limit
- If user exists, transfers them to this organization
- If user doesn't exist, sends invitation (to be implemented)

### Remove Member

```
DELETE /api/organization/members/:memberId
Authorization: Bearer <token>
```

**Requirements:**

- Current user must be owner or admin
- Cannot remove owner
- Cannot remove yourself
- Removed user gets new individual organization created automatically

### Update Member Role

```json
PATCH /api/organization/members/:memberId/role
Authorization: Bearer <token>
{
  "role": "admin"
}
```

**Requirements:**

- Only owner can change roles
- Cannot change owner role
- Valid roles: "admin", "member"

## Login Response

```json
{
  "token": "jwt_token_here",
  "user": {
    "id": "user_id",
    "name": "John Doe",
    "email": "john@example.com",
    "accountType": "individual",
    "role": "owner"
  },
  "organization": {
    "id": "org_id",
    "name": "John Doe's Workspace",
    "type": "individual",
    "plan": {
      "name": "Free",
      "limits": {
        "maxAgents": 1,
        "maxUsers": 1,
        "dailyCallLimit": 10
      }
    }
  }
}
```

## Plan Limits

Organizations are subject to plan limits:

- `maxUsers`: Maximum team members
- `maxAgents`: Maximum AI agents
- `dailyCallLimit`: Daily call quota
- `maxConcurrentCalls`: Concurrent call limit

Individual accounts typically have `maxUsers: 1` in their plan.

## Database Schema Changes

### User Model

- Added required `orgId` reference
- Added `accountType`: "individual" | "organization"
- Updated `role`: "owner" | "admin" | "member"

### Organization Model

- Added `type`: "individual" | "team"
- Added `ownerId` reference to owner user

## Converting Individual to Organization

To convert an individual account to team organization:

1. Update organization type to "team"
2. Upgrade to a plan with `maxUsers > 1`
3. Invite team members

(Conversion endpoint to be implemented)
