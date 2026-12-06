import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nextgen-test-'));
process.env.NEXTGEN_DB_PATH = path.join(tempDir, 'test-nextgen.db');

// Import after setting NEXTGEN_DB_PATH
const { createApiApp } = await import('../server/app.ts');
const { closeDb } = await import('../server/db/connection.ts');

let server: http.Server;
let baseUrl = '';

async function req(
  pathname: string,
  options: { method?: string; body?: unknown; token?: string } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}/api${pathname}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test.before(async () => {
  const app = createApiApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('Critical Security & Workflow Verification Suite', async () => {
  // 8. Unauthorized user cannot access private dashboard or admin data
  const unauthDash = await req('/player/dashboard');
  assert.equal(unauthDash.status, 401);
  const unauthAdmin = await req('/admin/overview');
  assert.equal(unauthAdmin.status, 401);

  // 0. Public overview returns configured WhatsApp group invite URL
  const overviewRes = await req('/overview');
  assert.equal(overviewRes.status, 200);
  assert.equal(
    overviewRes.data.settings.whatsapp_group_url,
    'https://chat.whatsapp.com/CZn9zoBQemvEAbl5tdRoKg?s=cl&p=a&iam=2'
  );

  // Player registration (no email, no gamingId, no platform required)
  const reg1 = await req('/auth/register', {
    method: 'POST',
    body: {
      whatsappUsername: 'TestStriker',
      whatsappNumber: '+254799001122',
      gamingUsername: 'TestStriker99',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
      country: 'Kenya',
      favouriteClub: 'Arsenal',
      acceptRules: true,
    },
  });
  assert.equal(reg1.status, 201);
  assert.ok(reg1.data.token);
  assert.equal(reg1.data.verification.whatsappNumber, '+254799001122');
  assert.equal((reg1.data.verification as any).verificationCode, undefined, 'Registration response must not leak OTP');
  const playerToken = reg1.data.token as string;
  const newPlayerId = reg1.data.user.playerId as number;

  // Verify public player profile never exposes private WhatsApp number or credentials
  const publicPlayers = await req('/players');
  assert.equal(publicPlayers.status, 200);
  const serializedPublic = JSON.stringify(publicPlayers.data);
  assert.ok(!serializedPublic.includes('+254799001122'), 'Public players endpoint leaked WhatsApp number');
  assert.ok(!serializedPublic.includes('password_hash'), 'Public players endpoint leaked password hash');

  const publicSingle = await req(`/players/${newPlayerId}`);
  assert.equal(publicSingle.status, 200);
  assert.equal(publicSingle.data.player.whatsapp_number, undefined);

  // 4 & 7. Player cannot assign admin role or change points/verified fields on profile
  const privEsc = await req('/player/profile', {
    method: 'PATCH',
    token: playerToken,
    body: {
      whatsappUsername: 'TestStriker',
      country: 'Kenya',
      favouriteClub: 'Arsenal',
      role: 'administrator',
    },
  });
  assert.equal(privEsc.status, 403);

  const pointsTamper = await req('/player/profile', {
    method: 'PATCH',
    token: playerToken,
    body: {
      whatsappUsername: 'TestStriker',
      country: 'Kenya',
      favouriteClub: 'Arsenal',
      points: 999,
    },
  });
  assert.equal(pointsTamper.status, 403);

  // 2, 3, 5, 6. Player cannot access admin routes, edit scores, approve results, or change leaderboard
  assert.equal((await req('/admin/overview', { token: playerToken })).status, 403);
  assert.equal(
    (
      await req('/admin/scores/1', {
        method: 'POST',
        token: playerToken,
        body: { homeScore: 9, awayScore: 0, reason: 'hack' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await req('/admin/submissions/1/review', {
        method: 'POST',
        token: playerToken,
        body: { decision: 'approve' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await req('/admin/leaderboard/adjust', {
        method: 'POST',
        token: playerToken,
        body: { playerId: newPlayerId, adjustment: 50, reason: 'cheat' },
      })
    ).status,
    403
  );

  // Reserved administrator identifier 254112167030 cannot be registered as a regular player
  const reservedReg = await req('/auth/register', {
    method: 'POST',
    body: {
      whatsappUsername: 'FakeAdmin',
      whatsappNumber: '+254112167030',
      gamingUsername: 'FakeAdminAccount',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
      country: 'Kenya',
      favouriteClub: 'Arsenal',
      acceptRules: true,
    },
  });
  assert.equal(reservedReg.status, 403);

  // Admin login via main login before bootstrap signals setup required
  const preClaimLogin = await req('/auth/login', {
    method: 'POST',
    body: {
      identifier: '254112167030',
      password: 'AnyPassword123!',
    },
  });
  assert.equal(preClaimLogin.status, 200);
  assert.equal(preClaimLogin.data.role, 'admin_setup_required');

  // Admin bootstrap (first-run claim for 254112167030) and lock verification
  const bootstrapStatus = await req('/admin/bootstrap-status');
  assert.equal(bootstrapStatus.status, 200);
  assert.equal(bootstrapStatus.data.adminIdentifier, '254112167030');
  assert.equal(bootstrapStatus.data.needsClaim, true);

  const claimRes = await req('/admin/bootstrap', {
    method: 'POST',
    body: {
      adminIdentifier: '254112167030',
      password: 'AdminUltraSecure2026!',
      confirmPassword: 'AdminUltraSecure2026!',
    },
  });
  assert.equal(claimRes.status, 201);

  // Repeat claim must be locked (403)
  const repeatClaim = await req('/admin/bootstrap', {
    method: 'POST',
    body: {
      adminIdentifier: '254112167030',
      password: 'AnotherPassword123!',
      confirmPassword: 'AnotherPassword123!',
    },
  });
  assert.equal(repeatClaim.status, 403);

  // Wrong password on /auth/login for 254112167030 must fail with 401
  const wrongMainAdminLogin = await req('/auth/login', {
    method: 'POST',
    body: {
      identifier: '254112167030',
      password: 'WrongPassword123!',
    },
  });
  assert.equal(wrongMainAdminLogin.status, 401);

  // Valid password on /auth/login for 254112167030 authenticates as administrator
  const mainAdminLogin = await req('/auth/login', {
    method: 'POST',
    body: {
      identifier: '254112167030',
      password: 'AdminUltraSecure2026!',
    },
  });
  assert.equal(mainAdminLogin.status, 200);
  assert.equal(mainAdminLogin.data.role, 'administrator');
  assert.equal(mainAdminLogin.data.admin.adminIdentifier, '254112167030');

  // Admin login via private portal
  const adminLogin = await req('/admin/login', {
    method: 'POST',
    body: {
      adminIdentifier: '254112167030',
      password: 'AdminUltraSecure2026!',
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token as string;
  assert.ok(adminToken);

  // Register a second real opponent player and have admin create an official tournament
  const reg2 = await req('/auth/register', {
    method: 'POST',
    body: {
      whatsappUsername: 'TestOpponent',
      whatsappNumber: '+254799003344',
      gamingUsername: 'TestOpponent88',
      password: 'SecurePassword123',
      confirmPassword: 'SecurePassword123',
      country: 'United Kingdom',
      favouriteClub: 'Real Madrid',
      acceptRules: true,
    },
  });
  assert.equal(reg2.status, 201);
  const opponentPlayerId = reg2.data.user.playerId as number;

  const tourneyRes = await req('/admin/tournaments', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Security Verification Cup',
      description: 'Official verification tournament.',
      format: 'league',
      status: 'in_progress',
      maxPlayers: 16,
      startDate: '2026-12-10',
    },
  });
  assert.equal(tourneyRes.status, 201);
  const testTournamentId = tourneyRes.data.tournamentId as number;

  // Admin creates a fixture involving our new players
  const fxRes = await req('/admin/fixtures', {
    method: 'POST',
    token: adminToken,
    body: {
      tournamentId: testTournamentId,
      homePlayerId: newPlayerId,
      awayPlayerId: opponentPlayerId,
      stage: 'Security Test Match',
      scheduledDate: '2026-12-10',
      scheduledTime: '20:00 UTC',
    },
  });
  assert.equal(fxRes.status, 201);
  const testFixtureId = fxRes.data.fixtureId as number;

  // Baseline leaderboard points for newPlayerId before submission
  const lbBefore = await req('/leaderboard');
  const pBefore = lbBefore.data.leaderboard.find((r: any) => r.player_id === newPlayerId);
  assert.equal(pBefore.total_points, 0);
  assert.equal(pBefore.matches_played, 0);

  // 9. Player submits result -> pending -> must NOT change official standings!
  const subRes = await req('/player/results/submit', {
    method: 'POST',
    token: playerToken,
    body: {
      fixtureId: testFixtureId,
      homeScore: 4,
      awayScore: 1,
      comments: 'Full time 4-1',
    },
  });
  assert.equal(subRes.status, 201);
  assert.equal(subRes.data.banner, 'RESULT SUBMITTED — WAITING FOR ADMIN APPROVAL.');
  const subId = subRes.data.submissionId as number;

  const lbWhilePending = await req('/leaderboard');
  const pWhilePending = lbWhilePending.data.leaderboard.find((r: any) => r.player_id === newPlayerId);
  assert.equal(pWhilePending.total_points, 0, 'Pending result changed leaderboard points!');
  assert.equal(pWhilePending.matches_played, 0, 'Pending result changed matches played!');

  // 10. Rejected submission must NOT change official standings!
  const rejectRes = await req(`/admin/submissions/${subId}/review`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'reject', reviewNotes: 'Need clearer screenshot' },
  });
  assert.equal(rejectRes.status, 200);

  const lbAfterReject = await req('/leaderboard');
  const pAfterReject = lbAfterReject.data.leaderboard.find((r: any) => r.player_id === newPlayerId);
  assert.equal(pAfterReject.total_points, 0);
  assert.equal(pAfterReject.matches_played, 0);

  // Player resubmits -> Admin approves -> Official standings & audit trail update!
  const subRes2 = await req('/player/results/submit', {
    method: 'POST',
    token: playerToken,
    body: {
      fixtureId: testFixtureId,
      homeScore: 3,
      awayScore: 1,
      comments: 'Screenshot verified',
    },
  });
  assert.equal(subRes2.status, 201);

  const approveRes = await req(`/admin/submissions/${subRes2.data.submissionId}/review`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'approve', reviewNotes: 'Verified official score' },
  });
  assert.equal(approveRes.status, 200);

  const lbAfterApprove = await req('/leaderboard');
  const pAfterApprove = lbAfterApprove.data.leaderboard.find((r: any) => r.player_id === newPlayerId);
  assert.equal(pAfterApprove.matches_played, 1);
  assert.equal(pAfterApprove.wins, 1);
  assert.equal(pAfterApprove.total_points, 3);

  // Verify score audit trail recorded the approval
  const auditRes = await req('/admin/score-audit-trail', { token: adminToken });
  assert.equal(auditRes.status, 200);
  const trailEntry = auditRes.data.trail.find((t: any) => t.fixture_id === testFixtureId);
  assert.ok(trailEntry);
  assert.equal(trailEntry.new_home_score, 3);
  assert.equal(trailEntry.new_away_score, 1);
  assert.equal(trailEntry.admin_identifier, '254112167030');

  // 11. WhatsApp verification OTP workflow (admin issues code -> invalid rejected -> valid verified)
  const otpIssueRes = await req(`/admin/players/${newPlayerId}/verification-code`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(otpIssueRes.status, 200);
  assert.match(String(otpIssueRes.data.verificationCode), /^\d{6}$/);
  assert.equal(otpIssueRes.data.whatsappNumber, '+254799001122');

  const wrongOtpRes = await req('/auth/whatsapp-verify/confirm', {
    method: 'POST',
    token: playerToken,
    body: { code: otpIssueRes.data.verificationCode === '000000' ? '999999' : '000000' },
  });
  assert.equal(wrongOtpRes.status, 400);

  const validOtpRes = await req('/auth/whatsapp-verify/confirm', {
    method: 'POST',
    token: playerToken,
    body: { code: otpIssueRes.data.verificationCode },
  });
  assert.equal(validOtpRes.status, 200);
  assert.equal(validOtpRes.data.isVerified, true);

  // 12. Custom tournament banner upload validation, creation, update & serving
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const badBannerRes = await req('/admin/tournaments', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Invalid Banner Cup',
      description: 'Should reject invalid image format.',
      format: 'knockout',
      status: 'upcoming',
      bannerDataUrl: 'data:text/plain;base64,SGVsbG8=',
    },
  });
  assert.equal(badBannerRes.status, 400);

  const createdWithBanner = await req('/admin/tournaments', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Custom Banner Cup',
      description: 'Tournament with custom uploaded image.',
      format: 'knockout',
      status: 'registration_open',
      maxPlayers: 16,
      bannerDataUrl: tinyPng,
    },
  });
  assert.equal(createdWithBanner.status, 201);
  const customBannerTourneyId = createdWithBanner.data.tournamentId as number;

  const adminTourneys = await req('/admin/tournaments', { token: adminToken });
  assert.equal(adminTourneys.status, 200);
  const createdTourneyRow = adminTourneys.data.tournaments.find((t: any) => t.id === customBannerTourneyId);
  assert.ok(createdTourneyRow);
  assert.match(String(createdTourneyRow.banner_url), /^\/api\/uploads\/tournament_[a-f0-9-]+\.png$/);

  const bannerFetch1 = await fetch(`${baseUrl}${createdTourneyRow.banner_url}`);
  assert.equal(bannerFetch1.status, 200);

  const patchedBanner = await req(`/admin/tournaments/${customBannerTourneyId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { bannerDataUrl: tinyPng },
  });
  assert.equal(patchedBanner.status, 200);
  assert.match(String(patchedBanner.data.bannerUrl), /^\/api\/uploads\/tournament_[a-f0-9-]+\.png$/);
  assert.notEqual(patchedBanner.data.bannerUrl, createdTourneyRow.banner_url);

  const bannerFetch2 = await fetch(`${baseUrl}${patchedBanner.data.bannerUrl}`);
  assert.equal(bannerFetch2.status, 200);

  // Clean up test-uploaded files from disk
  const { resolveSafeUploadPath } = await import('../server/services/uploadService.ts');
  for (const url of [createdTourneyRow.banner_url as string, patchedBanner.data.bannerUrl as string]) {
    const filePath = resolveSafeUploadPath(path.basename(url));
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  // 13. Node WhatsApp Bot routes enforce admin RBAC and phone validation
  assert.equal((await req('/admin/whatsapp-bot/status')).status, 401);
  assert.equal((await req('/admin/whatsapp-bot/status', { token: playerToken })).status, 403);
  assert.equal(
    (await req('/admin/whatsapp-bot/pair', { method: 'POST', token: playerToken, body: { phoneNumber: '254112167030' } }))
      .status,
    403
  );

  const botStatus = await req('/admin/whatsapp-bot/status', { token: adminToken });
  assert.equal(botStatus.status, 200);
  assert.equal(botStatus.data.bot.status, 'disconnected');

  const badPair = await req('/admin/whatsapp-bot/pair', {
    method: 'POST',
    token: adminToken,
    body: { phoneNumber: '123' },
  });
  assert.equal(badPair.status, 400);

  const testWhileDisconnected = await req('/admin/whatsapp-bot/test', {
    method: 'POST',
    token: adminToken,
    body: { phoneNumber: '+254799001122' },
  });
  assert.equal(testWhileDisconnected.status, 400);

  // 14. Password recovery request & confirmation workflow (with phone/username normalization)
  const unknownRecoverReq = await req('/auth/recover/request', {
    method: 'POST',
    body: { whatsappNumber: '254700000999', gamingUsername: 'NonExistentPlayer' },
  });
  assert.equal(unknownRecoverReq.status, 404);

  const selfRecoverReq = await req('/auth/recover/request', {
    method: 'POST',
    body: { whatsappNumber: '254799001122', gamingUsername: 'teststriker99' },
  });
  assert.equal(selfRecoverReq.status, 200);
  assert.equal(selfRecoverReq.data.delivered, false);
  assert.ok(selfRecoverReq.data.reason);

  const localFormatRecoverReq = await req('/auth/recover/request', {
    method: 'POST',
    body: { whatsappNumber: '0799001122' },
  });
  assert.equal(localFormatRecoverReq.status, 200);
  assert.equal(localFormatRecoverReq.data.whatsappNumber, '+254799001122');

  const adminRecoveryIssue = await req(`/admin/players/${newPlayerId}/reset-password`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(adminRecoveryIssue.status, 200);
  assert.match(String(adminRecoveryIssue.data.recoveryCode), /^\d{6}$/);
  assert.equal(adminRecoveryIssue.data.whatsappNumber, '+254799001122');

  const confirmRecovery = await req('/auth/recover/confirm', {
    method: 'POST',
    body: {
      whatsappNumber: '254799001122',
      code: adminRecoveryIssue.data.recoveryCode,
      newPassword: 'UpdatedPassword456!',
      confirmPassword: 'UpdatedPassword456!',
    },
  });
  assert.equal(confirmRecovery.status, 200);

  const reloginRes = await req('/auth/login', {
    method: 'POST',
    body: { identifier: 'teststriker99', password: 'UpdatedPassword456!' },
  });
  assert.equal(reloginRes.status, 200);
  assert.ok(reloginRes.data.token);

  const reloginByDigits = await req('/auth/login', {
    method: 'POST',
    body: { identifier: '254799001122', password: 'UpdatedPassword456!' },
  });
  assert.equal(reloginByDigits.status, 200);

  // 15. WhatsApp Group auto-update configuration & RBAC
  const freshPlayerToken = reloginRes.data.token as string;
  assert.equal((await req('/admin/whatsapp-bot/groups', { token: freshPlayerToken })).status, 403);
  const groupsRes = await req('/admin/whatsapp-bot/groups', { token: adminToken });
  assert.equal(groupsRes.status, 200);
  assert.equal(groupsRes.data.config.autoResults, true);

  const badGroupJid = await req('/admin/whatsapp-bot/group', {
    method: 'POST',
    token: adminToken,
    body: { groupJid: 'invalid-jid' },
  });
  assert.equal(badGroupJid.status, 400);

  const savedGroupCfg = await req('/admin/whatsapp-bot/group', {
    method: 'POST',
    token: adminToken,
    body: {
      groupJid: '120363000000000001@g.us',
      groupName: 'NEXTGEN Official Arena',
      autoResults: true,
      autoApprovals: true,
      autoDisputes: true,
      autoFixtures: false,
      autoAnnouncements: true,
    },
  });
  assert.equal(savedGroupCfg.status, 200);
  assert.equal(savedGroupCfg.data.config.groupJid, '120363000000000001@g.us');
  assert.equal(savedGroupCfg.data.config.autoFixtures, false);

  const groupTestWhileDisconnected = await req('/admin/whatsapp-bot/group/test', {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(groupTestWhileDisconnected.status, 400);
});
