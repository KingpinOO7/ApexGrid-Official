# Material requisition approval permission rule — v4.5.17

## Authority
Only the following may approve or reject a material requisition:
1. The global Owner/Admin account.
2. The exact active user explicitly assigned to that specific request by Owner/Admin.

A user's role, job title, project membership, building access, or ability to submit requests does not independently grant decision authority.

## Assignment
- Owner/Admin assigns an approver separately for each pending office or Field material request.
- The selected user must be active and have access to the request's building.
- Assignment is stored on the request (`approverId`, `approverName`, `assignedBy`, `assignedAt`).
- Only Owner/Admin can assign or change the assigned approver, and only while the request is Pending.

## Decision
- The server checks the signed-in user's ID against the request's saved `approverId`, or verifies global Owner/Admin authority.
- Only the authorized user sees decision controls in the inbox.
- A second decision after Approved/Rejected is refused.
- Field material request approval follows this rule. Existing supervisor rules for progress updates are unchanged.

## Data and audit
- Decision records store the deciding user's name and ID and timestamp.
- Field approvals mirror the request and decision metadata into the central material requisition ledger.
- No stock is increased merely by approving a requisition; stock changes only through stock receiving/issue workflows.
