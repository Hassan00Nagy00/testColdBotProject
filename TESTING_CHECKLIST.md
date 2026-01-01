# Testing Checklist

## Prerequisites

- [ ] MongoDB running
- [ ] Environment variables set (.env file):
  ```
  MONGO_URI=mongodb://localhost:27017/voiceflow-ai
  JWT_SECRET=your-secret-key-here
  PORT=5500
  ```
- [ ] Server dependencies installed: `npm install`

## Test Cases

### 1. Individual Account Registration

- [ ] **Register as individual**
  ```bash
  POST http://localhost:5500/api/auth/register
  {
    "name": "John Doe",
    "email": "john@example.com",
    "password": "SecurePass123!",
    "confirmPassword": "SecurePass123!",
    "accountType": "individual"
  }
  ```
  **Expected:**
  - ✓ Status 201
  - ✓ Returns JWT token
  - ✓ Returns user with `accountType: "individual"`
  - ✓ Returns organization with `type: "individual"`
  - ✓ User role is "owner"
  - ✓ Organization name is "John Doe's Workspace"

### 2. Organization Account Registration

- [ ] **Register as organization**
  ```bash
  POST http://localhost:5500/api/auth/register
  {
    "name": "Jane Smith",
    "email": "jane@example.com",
    "password": "SecurePass123!",
    "confirmPassword": "SecurePass123!",
    "accountType": "organization",
    "organizationName": "Acme Corp"
  }
  ```
  **Expected:**
  - ✓ Status 201
  - ✓ Returns JWT token
  - ✓ Returns user with `accountType: "organization"`
  - ✓ Returns organization with `type: "team"`
  - ✓ User role is "owner"
  - ✓ Organization name is "Acme Corp"

### 3. Login

- [ ] **Login with valid credentials**
  ```bash
  POST http://localhost:5500/api/auth/login
  {
    "email": "jane@example.com",
    "password": "SecurePass123!"
  }
  ```
  **Expected:**
  - ✓ Status 200
  - ✓ Returns JWT token
  - ✓ Returns user info
  - ✓ Returns organization with populated plan
  - ✓ Plan shows limits (maxAgents, maxUsers, etc.)

### 4. Get Organization Details

- [ ] **Get organization (authenticated)**
  ```bash
  GET http://localhost:5500/api/organization
  Authorization: Bearer YOUR_TOKEN
  ```
  **Expected:**
  - ✓ Status 200
  - ✓ Returns organization details
  - ✓ Returns members array (including current user)
  - ✓ Returns subscription with trial status
  - ✓ Shows plan limits

### 5. Invite Member (Team Organization Only)

- [ ] **Invite new member**
  ```bash
  POST http://localhost:5500/api/organization/members/invite
  Authorization: Bearer JANE_TOKEN (organization owner)
  {
    "email": "member@example.com",
    "role": "member"
  }
  ```
  **Expected:**
  - ✓ Status 200
  - ✓ Returns invitation message
- [ ] **Invite existing user**

  - First register John as individual
  - Then Jane (org owner) invites john@example.com
    **Expected:**
  - ✓ Status 200
  - ✓ John is transferred to Acme Corp
  - ✓ John's old individual org still exists but is orphaned
  - ✓ John's role set to specified role

- [ ] **Try to invite with individual account**
  ```bash
  POST http://localhost:5500/api/organization/members/invite
  Authorization: Bearer JOHN_TOKEN (individual account)
  {
    "email": "someone@example.com",
    "role": "member"
  }
  ```
  **Expected:**
  - ✓ Status 400
  - ✓ Error: "Individual accounts cannot have multiple members"

### 6. Remove Member

- [ ] **Remove member as owner**

  ```bash
  DELETE http://localhost:5500/api/organization/members/MEMBER_ID
  Authorization: Bearer JANE_TOKEN (owner)
  ```

  **Expected:**

  - ✓ Status 200
  - ✓ Member removed from organization
  - ✓ New individual organization created for removed member
  - ✓ Removed member becomes owner of new workspace

- [ ] **Try to remove owner**
      **Expected:**

  - ✓ Status 400
  - ✓ Error: "Cannot remove organization owner"

- [ ] **Try to remove self**
      **Expected:**
  - ✓ Status 400
  - ✓ Error: "Cannot remove yourself"

### 7. Update Member Role

- [ ] **Update role as owner**

  ```bash
  PATCH http://localhost:5500/api/organization/members/MEMBER_ID/role
  Authorization: Bearer JANE_TOKEN (owner)
  {
    "role": "admin"
  }
  ```

  **Expected:**

  - ✓ Status 200
  - ✓ Member role updated to "admin"

- [ ] **Try to update role as non-owner**
  ```bash
  PATCH http://localhost:5500/api/organization/members/SOMEONE_ID/role
  Authorization: Bearer ADMIN_TOKEN (admin, not owner)
  {
    "role": "admin"
  }
  ```
  **Expected:**
  - ✓ Status 403
  - ✓ Error: "Only organization owner can change member roles"

### 8. Error Cases

- [ ] **Register with existing email**

  - ✓ Status 409
  - ✓ Error: "Email already registered"

- [ ] **Register organization without name**

  ```json
  {
    "accountType": "organization"
    // missing organizationName
  }
  ```

  - ✓ Status 400
  - ✓ Validation error

- [ ] **Login with wrong password**

  - ✓ Status 401
  - ✓ Error: "Invalid Credentials"

- [ ] **Access protected route without token**
  - ✓ Status 401
  - ✓ Error: Unauthorized

### 9. Database Verification

After running tests, check MongoDB:

- [ ] **Users collection**

  ```javascript
  db.users.find().pretty();
  ```

  - ✓ All users have `orgId`
  - ✓ Individual users have `accountType: "individual"`
  - ✓ Org users have `accountType: "organization"`
  - ✓ First user in org has `role: "owner"`

- [ ] **Organizations collection**

  ```javascript
  db.organizations.find().pretty();
  ```

  - ✓ Individual orgs have `type: "individual"`
  - ✓ Team orgs have `type: "team"`
  - ✓ All orgs have `currentPlanId`
  - ✓ All orgs have `ownerId`
  - ✓ Slugs generated correctly

- [ ] **Plans collection**

  ```javascript
  db.plans.find().pretty();
  ```

  - ✓ Free plan exists
  - ✓ Has correct limits

- [ ] **Subscriptions collection**
  ```javascript
  db.subscriptions.find().pretty();
  ```
  - ✓ Each org has subscription
  - ✓ Status is "trialing"
  - ✓ trialEndsAt is 14 days from now
  - ✓ planId populated

## Quick Test Script

Create `test-api.sh`:

```bash
#!/bin/bash

BASE_URL="http://localhost:5500/api"

# Test 1: Register individual
echo "Test 1: Register Individual"
curl -X POST $BASE_URL/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "email": "john@test.com",
    "password": "SecurePass123!",
    "confirmPassword": "SecurePass123!",
    "accountType": "individual"
  }'

echo -e "\n\n"

# Test 2: Register organization
echo "Test 2: Register Organization"
curl -X POST $BASE_URL/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Jane Smith",
    "email": "jane@test.com",
    "password": "SecurePass123!",
    "confirmPassword": "SecurePass123!",
    "accountType": "organization",
    "organizationName": "Test Corp"
  }'

echo -e "\n\n"

# Test 3: Login
echo "Test 3: Login"
TOKEN=$(curl -s -X POST $BASE_URL/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "jane@test.com",
    "password": "SecurePass123!"
  }' | jq -r '.token')

echo "Token: $TOKEN"
echo -e "\n"

# Test 4: Get organization
echo "Test 4: Get Organization"
curl -X GET $BASE_URL/organization \
  -H "Authorization: Bearer $TOKEN"

echo -e "\n\n"
```

Make executable: `chmod +x test-api.sh`
Run: `./test-api.sh`

## Manual Test Flow

1. Start server: `npm start`
2. Use Postman or curl to test endpoints
3. Verify responses match expected format
4. Check MongoDB for data consistency
5. Test error cases
6. Test edge cases (plan limits, permissions, etc.)

## Success Criteria

✅ All registration types work  
✅ Login returns complete user + org data  
✅ Organization endpoints protected by auth  
✅ Permissions enforced correctly  
✅ Plan limits checked  
✅ Member management works  
✅ Individual accounts restricted appropriately  
✅ Data relationships correct in database  
✅ No orphaned records  
✅ Error handling works
