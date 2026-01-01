const User = require("../Models/user");
const Organization = require("../Models/organization");
const Subscription = require("../Models/subscribtion");

// Get organization details with members
async function getOrganization(req, res, next) {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId);

    if (!user || !user.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    const organization = await Organization.findById(user.orgId)
      .populate("currentPlanId")
      .populate("ownerId", "name email");

    const members = await User.find({ orgId: user.orgId }).select(
      "name email role accountType createdAt"
    );

    const subscription = await Subscription.findOne({
      orgId: user.orgId,
      status: { $in: ["trialing", "active", "past_due"] },
    }).populate("planId");

    res.json({
      organization: {
        id: organization._id,
        name: organization.name,
        // slug: organization.slug,
        type: organization.type,
        plan: organization.currentPlanId,
        owner: organization.ownerId,
        createdAt: organization.createdAt,
      },
      members,
      subscription,
    });
  } catch (err) {
    next(err);
  }
}

// Invite user to organization (for team accounts)
async function inviteMember(req, res, next) {
  try {
    const userId = req.user.id;
    const { email, role = "member" } = req.body;

    // Get current user's organization
    const currentUser = await User.findById(userId).populate("orgId");

    if (!currentUser || !currentUser.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    // Check if user is owner or admin
    if (!["owner", "admin"].includes(currentUser.role)) {
      const err = new Error("Only owners and admins can invite members");
      err.statusCode = 403;
      return next(err);
    }

    // Check if organization is team type
    if (currentUser.orgId.type !== "team") {
      const err = new Error("Individual accounts cannot have multiple members");
      err.statusCode = 400;
      return next(err);
    }

    // Check plan limits
    const subscription = await Subscription.findOne({
      orgId: currentUser.orgId._id,
      status: { $in: ["trialing", "active"] },
    }).populate("planId");

    if (!subscription) {
      const err = new Error("No active subscription found");
      err.statusCode = 400;
      return next(err);
    }

    const currentMemberCount = await User.countDocuments({
      orgId: currentUser.orgId._id,
    });
    if (currentMemberCount >= subscription.planId.limits.maxUsers) {
      const err = new Error(
        `Plan limit reached. Maximum ${subscription.planId.limits.maxUsers} users allowed.`
      );
      err.statusCode = 400;
      return next(err);
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      // User exists, update their organization
      if (existingUser.orgId.toString() === currentUser.orgId._id.toString()) {
        const err = new Error("User is already a member of this organization");
        err.statusCode = 400;
        return next(err);
      }

      // Transfer user to new organization
      existingUser.orgId = currentUser.orgId._id;
      existingUser.role = role;
      existingUser.accountType = "organization";
      await existingUser.save();

      return res.json({
        message: "User added to organization",
        member: {
          id: existingUser._id,
          name: existingUser.name,
          email: existingUser.email,
          role: existingUser.role,
        },
      });
    }

    // For new users, you would typically send an invitation email
    // For now, we'll return a message
    res.json({
      message: "Invitation would be sent to the email (not implemented yet)",
      invitedEmail: email,
      role,
    });
  } catch (err) {
    next(err);
  }
}

// Remove member from organization
async function removeMember(req, res, next) {
  try {
    const userId = req.user.id;
    const { memberId } = req.params;

    const currentUser = await User.findById(userId);

    if (!currentUser || !currentUser.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    // Check if user is owner or admin
    if (!["owner", "admin"].includes(currentUser.role)) {
      const err = new Error("Only owners and admins can remove members");
      err.statusCode = 403;
      return next(err);
    }

    const memberToRemove = await User.findById(memberId);

    if (
      !memberToRemove ||
      memberToRemove.orgId.toString() !== currentUser.orgId.toString()
    ) {
      const err = new Error("Member not found in this organization");
      err.statusCode = 404;
      return next(err);
    }

    // Cannot remove owner
    if (memberToRemove.role === "owner") {
      const err = new Error("Cannot remove organization owner");
      err.statusCode = 400;
      return next(err);
    }

    // Cannot remove yourself
    if (memberToRemove._id.toString() === userId) {
      const err = new Error(
        "Cannot remove yourself. Transfer ownership or delete the organization instead."
      );
      err.statusCode = 400;
      return next(err);
    }

    // Create a new individual organization for the removed member
    const Plan = require("../Models/plan");
    const defaultPlan = await Plan.findOne({ code: "starter" });

    const newOrg = await Organization.create({
      name: `${memberToRemove.name}'s Workspace`,
      type: "individual",
      currentPlanId: defaultPlan._id,
      ownerId: memberToRemove._id,
    });

    // Update member's organization
    memberToRemove.orgId = newOrg._id;
    memberToRemove.role = "owner";
    memberToRemove.accountType = "individual";
    await memberToRemove.save();

    // Create subscription for new org
    const trialEndsAt = new Date();
    trialEndsAt.setDate(trialEndsAt.getDate() + 14);

    await Subscription.create({
      orgId: newOrg._id,
      planId: defaultPlan._id,
      status: "trialing",
      startDate: new Date(),
      billingPeriod: "monthly",
      trialEndsAt: trialEndsAt,
    });

    res.json({
      message: "Member removed from organization",
      removedMember: {
        id: memberToRemove._id,
        name: memberToRemove.name,
        email: memberToRemove.email,
      },
    });
  } catch (err) {
    next(err);
  }
}

// Update member role
async function updateMemberRole(req, res, next) {
  try {
    const userId = req.user.id;
    const { memberId } = req.params;
    const { role } = req.body;

    if (!["admin", "member"].includes(role)) {
      const err = new Error("Invalid role. Must be 'admin' or 'member'");
      err.statusCode = 400;
      return next(err);
    }

    const currentUser = await User.findById(userId);

    if (!currentUser || !currentUser.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    // Only owner can change roles
    if (currentUser.role !== "owner") {
      const err = new Error("Only organization owner can change member roles");
      err.statusCode = 403;
      return next(err);
    }

    const member = await User.findById(memberId);

    if (!member || member.orgId.toString() !== currentUser.orgId.toString()) {
      const err = new Error("Member not found in this organization");
      err.statusCode = 404;
      return next(err);
    }

    if (member.role === "owner") {
      const err = new Error("Cannot change owner role");
      err.statusCode = 400;
      return next(err);
    }

    member.role = role;
    await member.save();

    res.json({
      message: "Member role updated",
      member: {
        id: member._id,
        name: member.name,
        email: member.email,
        role: member.role,
      },
    });
  } catch (err) {
    next(err);
  }
}

// Update organization details
async function updateOrganization(req, res, next) {
  try {
    const userId = req.user.id;
    const { name } = req.body;

    const currentUser = await User.findById(userId);

    if (!currentUser || !currentUser.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    // Only owner or admin can update organization details
    if (!["owner", "admin"].includes(currentUser.role)) {
      const err = new Error("Only owners and admins can update organization details");
      err.statusCode = 403;
      return next(err);
    }

    const organization = await Organization.findById(currentUser.orgId);
    
    if (name) {
      organization.name = name;
    }

    await organization.save();

    res.json({
      message: "Organization updated successfully",
      organization: {
        id: organization._id,
        name: organization.name,
        type: organization.type,
      }
    });
  } catch (err) {
    next(err);
  }
}

const Invitation = require("../Models/invitation");
const crypto = require("crypto");

// Create invitation link
async function createInvitation(req, res, next) {
  try {
    const userId = req.user.id;
    const { role = "member" } = req.body;

    const currentUser = await User.findById(userId).populate("orgId");

    if (!currentUser || !currentUser.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    if (!["owner", "admin"].includes(currentUser.role)) {
      const err = new Error("Only owners and admins can create invitations");
      err.statusCode = 403;
      return next(err);
    }

    // Generate random token
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiration

    const invitation = await Invitation.create({
      token,
      orgId: currentUser.orgId._id,
      inviterId: userId,
      role,
      expiresAt,
      maxUses: 100, // Allow multiple uses for a general link
    });

    // Valid only if configured in env, else fallback to origin or localhost:5173
    const baseUrl = process.env.CLIENT_URL || req.headers.origin || "http://localhost:5173"; 
    const inviteUrl = `${baseUrl}/invite/${token}`;

    res.json({
      message: "Invitation link created",
      invitation: {
        token,
        url: inviteUrl,
        expiresAt,
        role,
      },
    });
  } catch (err) {
    next(err);
  }
}

// Get invitation details (public-ish, but for logic)
async function getInvitation(req, res, next) {
  try {
    const { token } = req.params;

    const invitation = await Invitation.findOne({
      token,
      expiresAt: { $gt: new Date() },
    }).populate("orgId", "name type");

    if (!invitation) {
      const err = new Error("Invitation not found or expired");
      err.statusCode = 404;
      return next(err);
    }

    res.json({
      invitation: {
        orgName: invitation.orgId.name,
        orgType: invitation.orgId.type,
        role: invitation.role,
        inviterId: invitation.inviterId,
      },
    });
  } catch (err) {
    next(err);
  }
}

// Accept invitation
async function acceptInvitation(req, res, next) {
  try {
    const userId = req.user.id;
    const { token } = req.body;

    const invitation = await Invitation.findOne({
      token,
      expiresAt: { $gt: new Date() },
    }).populate("orgId");

    if (!invitation) {
      const err = new Error("Invitation not found or expired");
      err.statusCode = 404;
      return next(err);
    }

    const user = await User.findById(userId);

    // Check if already in this org
    if (user.orgId && user.orgId.toString() === invitation.orgId._id.toString()) {
      return res.json({ message: "You are already a member of this organization" });
    }
    
    // Check if already in another team org (if we restrict users to one team)
    // For now, simple implementation: Switch org
    
    // Logic: if user is "owner" of an "individual" org with no other members/resources, 
    // maybe we merge or just switch?
    // Let's just switch the user's pointer.
    
    user.orgId = invitation.orgId._id;
    user.role = invitation.role;
    user.accountType = "organization";
    await user.save();

    // Increment usage
    invitation.usedCount += 1;
    await invitation.save();

    res.json({
      message: `Joined ${invitation.orgId.name} successfully`,
      organization: invitation.orgId,
    });
  } catch (err) {
    next(err);
  }
}

async function requestPlanChange(req, res, next) {
  try {
    const userId = req.user.id;
    const { planType } = req.body;

    if (!["individual", "team"].includes(planType)) {
      const err = new Error("Invalid plan type.");
      err.statusCode = 400;
      return next(err);
    }

    const user = await User.findById(userId);

    if (!user || !user.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    if (user.role !== "owner") {
      const err = new Error("Only the organization owner can request a plan change.");
      err.statusCode = 403;
      return next(err);
    }

    const organization = await Organization.findById(user.orgId);

    if (organization.planChangeStatus === "pending") {
      const err = new Error("There is already a pending plan change request.");
      err.statusCode = 400;
      return next(err);
    }

    if (planType === "individual") {
      const memberCount = await User.countDocuments({ orgId: user.orgId });
      if (memberCount > 1) {
        const err = new Error("You must be the only member to downgrade to an individual plan.");
        err.statusCode = 400;
        return next(err);
      }
    }

    organization.planChangeRequest = planType;
    organization.planChangeStatus = "pending";
    await organization.save();

    res.json({
      message: "Plan change request submitted successfully. It is pending admin approval.",
      organization,
    });
  } catch (err) {
    next(err);
  }
}

async function cancelPlanChange(req, res, next) {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId);

    if (!user || !user.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    if (user.role !== "owner") {
      const err = new Error("Only the organization owner can cancel a plan change request.");
      err.statusCode = 403;
      return next(err);
    }

    const organization = await Organization.findById(user.orgId);

    if (organization.planChangeStatus !== "pending") {
      const err = new Error("No pending plan change request to cancel.");
      err.statusCode = 400;
      return next(err);
    }

    organization.planChangeRequest = null;
    organization.planChangeStatus = null;
    await organization.save();

    res.json({
      message: "Plan change request cancelled successfully.",
      organization,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOrganization,
  inviteMember,
  removeMember,
  updateMemberRole,
  updateOrganization,
  createInvitation,
  getInvitation,
  acceptInvitation,
  requestPlanChange,
  cancelPlanChange,
};
