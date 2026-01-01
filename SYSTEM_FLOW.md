# System Architecture Flow

## User Registration & Organization Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    NEW USER REGISTRATION                     │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
                    ┌──────────────────┐
                    │  Choose Account  │
                    │      Type        │
                    └──────────────────┘
                         /         \
                        /           \
                       ▼             ▼
            ┌──────────────┐  ┌──────────────┐
            │  Individual  │  │ Organization │
            │   Account    │  │   Account    │
            └──────────────┘  └──────────────┘
                   │                 │
                   │                 │
        ┌──────────▼─────────────────▼──────────┐
        │                                        │
        │  1. Create Organization                │
        │     - Individual: "User's Workspace"   │
        │     - Org: Custom name                 │
        │     - Type: individual/team            │
        │                                        │
        │  2. Create User                        │
        │     - Role: owner                      │
        │     - Link to organization             │
        │                                        │
        │  3. Assign Default Plan                │
        │     - Free plan                        │
        │     - 14-day trial                     │
        │                                        │
        │  4. Create Subscription                │
        │     - Status: trialing                 │
        │                                        │
        └────────────────────────────────────────┘
                         │
                         ▼
        ┌────────────────────────────────────────┐
        │         User + Organization +          │
        │         Plan + Subscription            │
        │              Created ✓                 │
        └────────────────────────────────────────┘
```

## Organization Structure

```
┌──────────────────────────────────────────────────────────────┐
│                        ORGANIZATION                           │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  Type: Individual                                    │    │
│  │  ├─ Max Users: 1                                    │    │
│  │  └─ Owner gets personal workspace                   │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  Type: Team                                          │    │
│  │  ├─ Max Users: Based on plan                        │    │
│  │  ├─ Owner (1): Full control                         │    │
│  │  ├─ Admins (*): Manage members, settings            │    │
│  │  └─ Members (*): Basic access                       │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
│  Resources Shared Across Organization:                       │
│  ├─ Plan & Subscription                                      │
│  ├─ API Keys                                                 │
│  ├─ AI Agents                                                │
│  ├─ Phone Numbers                                            │
│  ├─ Calls & Transcripts                                      │
│  └─ Usage Limits                                             │
└──────────────────────────────────────────────────────────────┘
```

## User Roles & Permissions

```
┌─────────────────────────────────────────────────────────┐
│                          OWNER                           │
│  ✓ Full organization control                            │
│  ✓ Manage billing & plans                               │
│  ✓ Invite/remove members                                │
│  ✓ Change member roles                                  │
│  ✓ Delete organization                                  │
│  ✓ Transfer ownership                                   │
│  ✓ All admin & member permissions                       │
└─────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────┐
│                         ADMIN                            │
│  ✓ Invite/remove members                                │
│  ✓ Manage organization settings                         │
│  ✓ Create/edit agents                                   │
│  ✓ View all calls & analytics                           │
│  ✓ Manage API keys                                      │
│  ✓ All member permissions                               │
│  ✗ Cannot change roles                                  │
│  ✗ Cannot manage billing                                │
└─────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────┐
│                        MEMBER                            │
│  ✓ Use AI agents                                        │
│  ✓ Make calls                                           │
│  ✓ View own data                                        │
│  ✓ Basic analytics                                      │
│  ✗ Cannot manage members                                │
│  ✗ Cannot change settings                               │
└─────────────────────────────────────────────────────────┘
```

## Team Management Flow

```
┌──────────────────────────────────────────────────────────┐
│           INVITE MEMBER TO ORGANIZATION                   │
└──────────────────────────────────────────────────────────┘
                         │
                         ▼
            ┌────────────────────────┐
            │ Owner/Admin invites    │
            │ member@example.com     │
            └────────────────────────┘
                         │
                         ▼
            ┌────────────────────────┐
            │  Check Permissions     │
            │  - Is team org?        │
            │  - Within plan limit?  │
            └────────────────────────┘
                         │
                         ▼
            ┌────────────────────────┐
            │  User exists?          │
            └────────────────────────┘
                    /           \
                   /             \
                  ▼               ▼
         ┌─────────────┐   ┌──────────────┐
         │   Exists    │   │  New User    │
         │             │   │              │
         │  Transfer   │   │  Send        │
         │  to new org │   │  invitation  │
         │             │   │  email       │
         └─────────────┘   └──────────────┘
                    \             /
                     \           /
                      ▼         ▼
            ┌────────────────────────┐
            │  Member added to org   │
            │  with specified role   │
            └────────────────────────┘
```

## Remove Member Flow

```
┌──────────────────────────────────────────────────────────┐
│           REMOVE MEMBER FROM ORGANIZATION                 │
└──────────────────────────────────────────────────────────┘
                         │
                         ▼
            ┌────────────────────────┐
            │  Owner/Admin removes   │
            │  member                │
            └────────────────────────┘
                         │
                         ▼
            ┌────────────────────────┐
            │  Validations:          │
            │  - Not owner           │
            │  - Not self            │
            │  - Has permission      │
            └────────────────────────┘
                         │
                         ▼
            ┌────────────────────────┐
            │  1. Create new org     │
            │     for removed user   │
            │                        │
            │  2. Transfer user to   │
            │     new individual org │
            │                        │
            │  3. User becomes owner │
            │     of new workspace   │
            └────────────────────────┘
                         │
                         ▼
            ┌────────────────────────┐
            │  Member removed but    │
            │  still has access via  │
            │  their own workspace   │
            └────────────────────────┘
```

## Data Relationships

```
┌─────────────┐
│    User     │
│ ┌─────────┐ │
│ │  orgId  │─┼─────────┐
│ │  role   │ │         │
│ └─────────┘ │         │
└─────────────┘         │
                        ▼
                ┌──────────────────┐
                │  Organization    │
                │ ┌──────────────┐ │
                │ │ currentPlanId│─┼────────┐
                │ │   ownerId    │ │        │
                │ │    type      │ │        │
                │ └──────────────┘ │        │
                └──────────────────┘        │
                        │                   │
                        │                   ▼
                        │           ┌─────────────┐
                        │           │    Plan     │
                        │           │ ┌─────────┐ │
                        │           │ │ limits  │ │
                        │           │ │features │ │
                        │           │ └─────────┘ │
                        │           └─────────────┘
                        │
                        ▼
                ┌──────────────────┐
                │  Subscription    │
                │ ┌──────────────┐ │
                │ │   planId     │─┼────┐
                │ │   status     │ │    │
                │ │  trialEndsAt │ │    │
                │ └──────────────┘ │    │
                └──────────────────┘    │
                                        │
            ┌───────────────────────────┘
            │
            ▼
    ┌──────────────┐
    │ Resources    │
    │ ┌──────────┐ │
    │ │ Agents   │ │
    │ │ Calls    │ │
    │ │ API Keys │ │
    │ └──────────┘ │
    └──────────────┘
```

## API Endpoints Summary

```
Authentication:
POST   /api/auth/register      → Create user + org
POST   /api/auth/login         → Get token + org data
GET    /api/auth/me            → Get current user

Organization:
GET    /api/organization       → Get org details
POST   /api/organization/members/invite           → Add member
DELETE /api/organization/members/:memberId        → Remove member
PATCH  /api/organization/members/:memberId/role   → Update role
```
