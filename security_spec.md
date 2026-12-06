# RP BOY Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **No Public Registration**: Only verified Admins (`isAdmin()`) may create documents in `/employees/{employeeUid}`.
2. **Employee PII & Self-Only Isolation**: Employees may only `get` or `list` `/employees`, `/attendance`, `/routePoints`, `/workReports`, and `/notifications` where `uid == request.auth.uid` (or `targetUid == request.auth.uid` for notifications).
3. **Immutable Admin-Controlled Fields**: Employees cannot alter `employeeId`, `name`, `mobile`, `assignedArea`, `routeColor`, `uid`, `createdAt`, or assign `Suspended` status.
4. **Activation Gate**: An employee may transition `accountStatus` from `'Pending Activation'` to `'Active'` ONLY by providing a valid `profilePhotoUrl` and `profilePhotoPath`. They cannot start duty (`On Duty`), create attendance records, or push route points while `'Pending Activation'` or `'Suspended'`.
5. **Active-Duty GPS Enforcement**: `/routePoints` creation is strictly rejected unless the employee document has `accountStatus == 'Active'` AND `dutyStatus == 'On Duty'`.
6. **Terminal Attendance Lock**: Once an `/attendance` record transitions from `'On Duty'` to `'Completed'`, no employee may modify it further.
7. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must match `request.time`.
8. **Write-Only Password Recovery**: Unauthenticated callers can submit a validated `/passwordResetRequests` entry (`status: 'Pending'`), but cannot read or list any reset requests.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Employee Read**: Unauthenticated client requests `get /employees/emp1`.
2. **Public Self-Registration**: Authenticated non-admin attempts `create /employees/{uid}` to register themselves.
3. **Cross-Employee Location Snooping**: Employee A (`uid_a`) runs `list /routePoints` querying `uid == 'uid_b'`.
4. **Cross-Employee Selfie/Attendance Read**: Employee A (`uid_a`) runs `get /attendance/att_b` belonging to `uid_b`.
5. **Admin-Field Tampering**: Employee A attempts `update /employees/uid_a` changing `employeeId`, `assignedArea`, or `name`.
6. **Shadow Field Injection**: Employee A attempts `create /workReports/rep1` including ghost field `isApprovedByAdmin: true`.
7. **Off-Duty Route Injection**: Employee A (`dutyStatus == 'Off Duty'`) attempts `create /routePoints/pt1`.
8. **Pending-Account Attendance Bypass**: Employee with `accountStatus == 'Pending Activation'` attempts `create /attendance/att1`.
9. **Completed Attendance Tampering**: Employee A attempts `update /attendance/att_completed` after `status == 'Completed'`.
10. **Cross-Employee Notification Spoofing**: Employee A attempts `create /notifications/n1` with `targetRole: 'employee', targetUid: 'uid_b'`.
11. **Admin Email Spoofing (Unverified Email)**: Caller with `token.email == 'girinakul519@gmail.com'` and `token.email_verified == false` attempts `list /employees`.
12. **Resource Poisoning (Oversized String / Invalid ID)**: Employee A attempts `create /workReports/!invalid_id!` or submits `workCompleted` > 2000 characters.
