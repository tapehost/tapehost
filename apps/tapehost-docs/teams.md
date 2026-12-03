---
description: Create organizations, invite teammates, and manage owner and member roles on Tapehost.
---

# Organizations

Tapehost groups projects, deployments, and access under an **organization**. You sign in once, pick an org, and everyone on the team sees the same projects.

## Create an organization

When you register, Tapehost creates your first organization. You are its **owner**. You can create additional organizations from the dashboard when your account supports multiple orgs.

Switch organizations from the sidebar or account menu. Projects and deployments belong to the active organization.

## Invite teammates

Owners can invite people from **Members** → **Invitations**:

1. Open the dashboard and go to **Members**.
2. Choose **Invite** and enter an email address.
3. Pick **member** (default). Owners assign the **owner** role when creating the invite if someone else should own the org later.
4. Send the invite. The recipient accepts from the invitation link or signs up with that email.

Pending invites appear on the Invitations list until they are accepted, declined, or canceled. Accepted members show up on **Members**.

## Roles

| Role | What it means |
|------|----------------|
| **Owner** | Full control: billing-related settings where applicable, inviting and removing members, and org-level configuration. Each org has at least one owner. |
| **Member** | Works inside the org on projects and deployments allowed by your permissions. Cannot remove the owner or delete the organization. |

Tapehost may expose more granular permissions on projects; the baseline is **owner** vs **member**.

## Remove a member

Owners can remove a **member** from the organization from **Members**. Removing someone revokes access to that org; it does not delete their Tapehost account.

## Next steps

- [Going LIVE](/going-live) — connect GitHub, fund the operator, and deploy.
- [Deployments](/deployments) — auto deploy and manual releases.