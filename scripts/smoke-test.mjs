// End-to-end smoke test for a RUNNING API. Needs seeded data and AUTH_DEV_LOGIN=true.
//   pnpm db:seed && pnpm --filter @tracker/api dev     (in one terminal)
//   node scripts/smoke-test.mjs                         (in another)
// Override the target with API_URL=http://localhost:3001/api/v1

const BASE = process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN = process.env.SMOKE_ADMIN ?? 'boss@example.com';
let passed = 0;
let failed = 0;

function check(name, ok, detail = '') {
  if (ok) {
    passed++;
    console.log(`  ok    ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name} ${detail}`);
  }
}

class Client {
  cookie = '';
  async req(method, path, body, { csrf = true } = {}) {
    const headers = { 'content-type': 'application/json' };
    if (csrf) headers['x-requested-with'] = 'tracker';
    if (this.cookie) headers.cookie = this.cookie;
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    const setCookie = res.headers.getSetCookie?.() ?? [];
    for (const c of setCookie) {
      const pair = c.split(';')[0];
      if (pair.startsWith('at_session=')) this.cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
    return { status: res.status, json, text, headers: res.headers };
  }
  get = (p) => this.req('GET', p);
  post = (p, b) => this.req('POST', p, b);
  patch = (p, b) => this.req('PATCH', p, b);
  async login(email) {
    const r = await this.req('POST', '/auth/dev-login', { email });
    if (r.status !== 200 && r.status !== 201) throw new Error(`dev-login failed for ${email}: ${r.status} ${r.text}`);
    return r.json;
  }
}

const anon = new Client();
const admin = new Client();
const manager = new Client();
const ravi = new Client();
const meera = new Client();

console.log(`Smoke test against ${BASE}\n`);

console.log('Basics and security');
let r = await anon.get('/health');
check('health endpoint is up and database reachable', r.status === 200 && r.json?.db === 'up', r.text);
r = await anon.get('/auth/options');
check('login options are public', r.status === 200 && 'devLogin' in r.json);
r = await anon.get('/auth/me');
check('protected route needs a session (401)', r.status === 401 && r.json?.code === 'UNAUTHENTICATED');
r = await anon.req('POST', '/auth/dev-login', { email: ADMIN }, { csrf: false });
check('writes without the CSRF header are refused (403)', r.status === 403 && r.json?.code === 'CSRF');

console.log('\nSign in');
const adminUser = await admin.login(ADMIN);
check('admin signs in', adminUser.role === 'ADMIN');
const managerUser = await manager.login('asha@example.com');
check('manager signs in', managerUser.role === 'MANAGER');
const raviUser = await ravi.login('ravi@example.com');
const meeraUser = await meera.login('meera@example.com');
r = await manager.get('/auth/me');
check('session cookie works for /auth/me', r.status === 200 && r.json.email === 'asha@example.com');

console.log('\nProjects and rollups');
r = await manager.get('/projects');
const project = r.json?.find((p) => p.name === 'Customer Portal');
if (!project || project.counts?.total !== 5) {
  console.log(
    '\nThe sample data is not in its original state (this test changes it as it runs).\n' +
      'Start from a clean database, then run the test again:\n' +
      '  pnpm db:reset      (wipes the database and re-applies the migrations)\n' +
      '  pnpm db:seed\n',
  );
  process.exit(2);
}
check('sample project is listed with counts', r.status === 200 && !!project && project.counts?.total === 5, r.text.slice(0, 200));
r = await manager.get(`/projects/${project.id}/summary`);
check('project summary has counts', r.status === 200 && r.json.counts.blocked === 1);
r = await manager.get('/reports/overview');
check('overview groups projects by health', r.status === 200 && r.json.projects.length >= 1 && r.json.attention.length >= 1);

console.log('\nActivities and the state machine');
r = await manager.get(`/activities?projectId=${project.id}`);
const byTitle = Object.fromEntries(r.json.map((a) => [a.title, a]));
const ci = byTitle['Set up CI pipeline'];
const api = byTitle['Build project API'];
const plan = byTitle['Write test plan'];
check('five seeded activities found', r.json.length === 5);
check('blocked activity is flagged stale', ci.status === 'BLOCKED' && ci.isStale === true);
check('overdue activity is flagged', byTitle['Review dashboard mock-ups'].isOverdue === true);

r = await ravi.post(`/activities/${api.id}/updates`, { toStatus: 'BLOCKED' });
check('blocking without a reason is rejected (400)', r.status === 400 && r.json?.code === 'VALIDATION_ERROR');
r = await ravi.post(`/activities/${plan.id}/updates`, { toStatus: 'IN_PROGRESS' });
check("a member cannot change someone else's activity (403)", r.status === 403);
r = await manager.post(`/activities/${plan.id}/updates`, { toStatus: 'DONE' });
check('invalid transition NOT_STARTED -> DONE is rejected (400)', r.status === 400 && r.json?.code === 'INVALID_TRANSITION');
r = await ravi.post(`/activities/${api.id}/updates`, { toStatus: 'IN_REVIEW', note: 'Ready for review', hoursLogged: 3 });
check('assignee moves work to IN_REVIEW and logs hours', r.status === 201 && r.json.status === 'IN_REVIEW' && r.json.loggedHours === 3, r.text.slice(0, 200));
r = await ravi.post(`/activities/${ci.id}/updates`, { toStatus: 'IN_PROGRESS', note: 'Access granted' });
check('blocked activity resumes and clears its blocker', r.status === 201 && r.json.status === 'IN_PROGRESS' && r.json.blockedReason === null);
r = await ravi.post(`/activities/${ci.id}/updates`, { toStatus: 'BLOCKED', note: 'Waiting for secrets' });
check('blocking with a reason works', r.status === 201 && r.json.blockedReason === 'Waiting for secrets');

r = await manager.get(`/activities/${api.id}`);
check('history records every transition', r.status === 200 && r.json.updates.length >= 2 && r.json.updates[0].toStatus === 'IN_REVIEW');

console.log('\nOptimistic locking');
const fresh = (await manager.get(`/activities/${plan.id}`)).json;
r = await manager.patch(`/activities/${plan.id}`, { updatedAt: fresh.updatedAt, title: 'Write the test plan' });
check('edit with the current updatedAt succeeds', r.status === 200 && r.json.title === 'Write the test plan', r.text.slice(0, 200));
r = await manager.patch(`/activities/${plan.id}`, { updatedAt: fresh.updatedAt, title: 'Stale edit' });
check('edit with an old updatedAt is a conflict (409)', r.status === 409 && r.json?.code === 'STALE_EDIT');

console.log('\nPermissions');
r = await meera.post('/projects', { name: 'Nope', teamId: project.teamId, ownerId: managerUser.id });
check('a member cannot create projects (403)', r.status === 403);
r = await manager.post('/activities', {
  projectId: project.id,
  title: 'Smoke test activity',
  assigneeId: meeraUser.id,
  estimatedHours: 2,
  dueDate: new Date(Date.now() + 3 * 86400000).toISOString(),
});
check('manager creates and assigns an activity', r.status === 201 && r.json.assigneeId === meeraUser.id, r.text.slice(0, 200));
r = await manager.patch(`/users/${meeraUser.id}`, { role: 'VIEWER' });
check('a manager cannot change roles (403)', r.status === 403);
r = await admin.patch(`/users/${adminUser.id}`, { role: 'MEMBER' });
check('an admin cannot demote themselves (400)', r.status === 400 && r.json?.code === 'SELF_CHANGE');

console.log('\nHealth, notifications and reports');
r = await manager.get(`/projects/${project.id}`);
check('project health was recalculated after changes', ['GREEN', 'AMBER', 'RED'].includes(r.json.health) && !!r.json.healthReason, r.text.slice(0, 250));
r = await meera.get('/notifications');
check('assignee received an ASSIGNED notification', r.status === 200 && r.json.items.some((n) => n.type === 'ASSIGNED'), r.text.slice(0, 200));
r = await ravi.post('/notifications/read', { all: true });
check('notifications can be marked read', r.status === 201 && typeof r.json.updated === 'number');
r = await manager.get(`/reports/team/${(await manager.get('/teams')).json[0].id}`);
check('team report lists workload per member', r.status === 200 && r.json.workload.length === 3);
r = await manager.get(`/reports/person/${raviUser.id}`);
check('person report has status breakdown', r.status === 200 && 'IN_PROGRESS' in r.json.byStatus);
r = await manager.get(`/reports/export.csv?projectId=${project.id}`);
check('CSV export works', r.status === 200 && r.text.includes('Project,Activity,Assignee') && r.headers.get('content-type')?.includes('text/csv'));

console.log('\nTeams and users');
r = await admin.post('/users', { email: 'newbie@example.com', name: 'New Bie', role: 'MEMBER' });
check('admin pre-creates a user by email', r.status === 201 || r.status === 409, r.text.slice(0, 200));
r = await manager.get('/teams');
check('teams list includes members', r.status === 200 && r.json[0].members.length >= 3);

console.log('\nActivity log');
r = await ravi.post(`/activities/${api.id}/comments`, { body: 'Looks good to me' });
check('a comment can be added', r.status === 201);
r = await admin.get('/audit?take=200');
const log = r.json?.items ?? [];
check('the activity log is readable by an admin', r.status === 200 && log.length > 5 && r.json.total >= log.length, r.text.slice(0, 200));
check('sign-ins are logged', log.some((e) => e.entity === 'Session' && e.action === 'LOGIN' && /signed in/.test(e.summary)));
const stEntry = log.find((e) => e.entity === 'Activity' && e.action === 'STATUS');
check('status changes are logged as a readable sentence', !!stEntry && /moved ".+" from .+ to .+/.test(stEntry.summary) && !!stEntry.actorName && stEntry.projectName === 'Customer Portal', JSON.stringify(stEntry));
check('edits keep the old and new values', log.some((e) => e.entity === 'Activity' && e.action === 'UPDATE' && e.diff?.title?.[1] === 'Write the test plan'));
check('comments are logged', log.some((e) => e.entity === 'Comment' && /commented on/.test(e.summary)));
check('new users are logged', log.some((e) => e.entity === 'User' && e.action === 'CREATE'));
check('the IP address is recorded', log.some((e) => !!e.ip));
r = await admin.get('/audit?entity=Activity&action=STATUS');
check('filtering by type and action works', r.json.items.length >= 3 && r.json.items.every((e) => e.entity === 'Activity' && e.action === 'STATUS'));
r = await admin.get('/audit?q=commented');
check('searching the text works', r.json.items.length >= 1 && r.json.items.every((e) => /commented/i.test(e.summary)));
r = await manager.get('/audit');
check('managers cannot read the log (403)', r.status === 403);
r = await admin.get('/audit/export.csv');
check('the log can be exported to CSV', r.status === 200 && r.text.includes('What happened') && r.text.includes('signed in'));

await anon.post('/auth/logout');
r = await admin.post('/auth/logout');
r = await admin.get('/auth/me');
check('logout clears the session (401 afterwards)', r.status === 401);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
