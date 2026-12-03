import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { registerMoneyChecks } from './money-checks.mjs';

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const support = read('support.json');
const trace = read('trace.json');
const exam = read('exam.json');
const deadlines = read('deadlines.json');

registerMoneyChecks();

test('retry retains the intent; only a persisted send has a receipt', () => {
  const key = support.createRequest.requestKey;
  const pending = {requestKey: key};
  assert.deepEqual(support.sends, [
    {state: 'NOT_SENT', ...pending}, {state: 'CHECKING', ...pending},
    {state: 'RECEIVED', ...pending, receipt: {ticketId: 'HT-24', receivedAt: '2026-12-01T17:01:00Z'}},
  ]);
  assert.deepEqual(support.lookup, [
    {owner: 'A', requestKey: key, result: 'RECORDED', ticketId: 'HT-24'},
    {owner: 'B', requestKey: key, result: 'NOT_RECORDED'},
  ]);
});

test('learner projection contains only the public message and its files', () => {
  const select = ({messageId, text, files}) => ({messageId, text, files});
  assert.deepEqual(support.messages.map(m => [m.messageId, m.visibility]), [['MSG-P','PUBLIC'],['MSG-I','INTERNAL']]);
  assert.deepEqual(support.learnerMessages, {items: [select(support.messages[0])], nextCursor: null});
  assert.deepEqual(support.learnerMessages.items[0].files, [{id:'FILE-P', name:'ket-qua.pdf'}]);
});

test('unknown and foreign sources have the same mobile 404; admin denial is neutral', () => {
  const notFound = read('../../mobile/api/attempts-asset-404-not-found.json');
  const validation = read('../../mobile/auth/login-400-validation-failed.json');
  const errors = Object.fromEntries(support.errors.map(e => [e.case, e]));
  for (const e of Object.values(errors)) assert.deepEqual(Object.keys(e.body).sort(), Object.keys(notFound).sort());
  for (const name of ['missing','foreign']) {
    assert.equal(errors[name].status, 404);
    assert.deepEqual({...errors[name].body, traceId: notFound.traceId}, notFound);
    assert.match(errors[name].body.traceId, /^[\da-f-]{36}$/i);
  }
  assert.equal(errors['admin-denied'].status, 403);
  assert.equal(errors['admin-denied'].body.code, 'FORBIDDEN');
  assert.deepEqual(errors['admin-denied'].body.fieldErrors, []);
  const field = errors['missing-description'].body;
  assert.equal(field.code, validation.code);
  assert.deepEqual(Object.keys(field.fieldErrors[0]).sort(), Object.keys(validation.fieldErrors[0]).sort());
  assert.equal(field.fieldErrors[0].field, 'description');
});

test('unavailable edges in either direction publish a state alone', () => {
  const expect = [
    ['RESTRICTED','FORWARD'], ['RESTRICTED','REVERSE'],
    ['NOT_APPLICABLE','REVERSE'], ['NOT_APPLICABLE','FORWARD'],
    ['NOT_YET','FORWARD'], ['NOT_YET','REVERSE'],
    ['MISSING_SOURCE','REVERSE'], ['MISSING_SOURCE','FORWARD'],
  ];
  assert.deepEqual(trace.unavailable.map(r => [r.expected.state,r.direction]), expect);
  for (const {expected} of trace.unavailable) assert.deepEqual(Object.keys(expected), ['state'], expected.state);
  assert.deepEqual(trace.unavailable.filter(r => r.expected.state === 'RESTRICTED').map(r => r.scope),
    ['AUDIT_WITHOUT_ATTEMPT','AUDIT_WITHOUT_ORDER']);
  assert.equal(trace.unavailable.find(r => r.origin.id === 'LT-LEGACY').expected.state, 'MISSING_SOURCE');
});

test('two payment histories and archived versions have exact reachable target sets', () => {
  const key = r => r.kind + ':' + r.id + (r.version ? ':' + r.version : '');
  const connected = (origin, direction) => {
    const reached = new Set([key(origin)]);
    for (;;) {
      const size = reached.size;
      for (const {from,to} of trace.links) {
        const [source, target] = direction === 'FORWARD' ? [from, to] : [to, from];
        if (reached.has(key(source))) reached.add(key(target));
      }
      if (size === reached.size) { reached.delete(key(origin)); return reached; }
    }
  };
  const expected = [
    ['DH-2401','GR-2401','LT-2401','EX-2401:v3','Q-1:v1','RS-2401:v2','RS-2401:v1','MX-1:v2','PROD-1:v1'],
    ['GR-2401','DH-2401','TT-2401','TRY-2401','TRY-2402','TT-2402'],
    ['DH-2501','GR-2501','LT-2501','RF-2501','L-2503'], ['GR-2501','DH-2501','TT-2501'],
    ['ADJ-24','LT-FAULT'], ['ASSIGN-1','CLASS-1'],
    ['DH-2401','GR-2401','LT-2401','EX-2401:v3','Q-1:v1','RS-2401:v2','RS-2401:v1','MX-1:v2','PROD-1:v1','RF-2402'],
  ];
  assert.deepEqual(trace.examples.map(r => r.origin.id), ['TT-2401','LT-2401','TT-2501','LT-2501','GR-COMP','GR-CLASS','TT-2402']);
  for (const [i, {origin,direction,expected: response}] of trace.examples.entries()) {
    assert.equal(response.state, 'PRESENT');
    assert.deepEqual(response.targets.map(r => r.version ? r.id + ':' + r.version : r.id), expected[i]);
    assert.deepEqual(connected(origin, direction), new Set(response.targets.map(key)));
  }
  assert.ok(!connected(trace.examples[2].origin, 'FORWARD').has('ORDER:DH-2401'));
  const ledger = read('money.json').scenarios;
  for (const {origin, expected} of trace.examples.filter(r => r.origin.kind === 'PAYMENT')) {
    const booking = [...ledger.threeDays.rows, ...ledger.reversal.rows].filter(r => r.paymentId === origin.id);
    const targetIds = expected.targets.map(r => r.id);
    assert.ok(booking.length > 0, origin.id);
    for (const row of booking) {
      assert.ok(targetIds.includes(row.orderId), row.orderId);
      if (row.refundId) assert.ok(targetIds.includes(row.refundId), row.refundId);
    }
  }
  const direct = trace.directLookup.map(({target, expectedEventIds}) => {
    const ids = trace.events.filter(e => key(e.target) === key(target)).map(e => e.eventId);
    assert.deepEqual(ids, expectedEventIds);
    return ids;
  });
  assert.deepEqual(direct, [['EV-1'],['EV-3']]);
  const url = new URL(trace.navigation.url, 'https://example.invalid');
  assert.equal(url.pathname, '/audit');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    targetType:'PAYMENT', targetId:'TT-2401', returnTo:'/support/tickets/HT-24',
  });
  assert.equal(trace.navigation.from, url.searchParams.get('returnTo'));
});

test('an unavailable as-of snapshot cannot return replacement rows', () => {
  const {request, accepted, expired} = support.snapshot;
  assert.equal(request.filter.zone, 'Asia/Ho_Chi_Minh');
  assert.equal(accepted.filterVersion, request.filterVersion);
  assert.deepEqual(accepted.watermarks, {commerce:12, attempt:4});
  assert.equal(accepted.scopeVersion, 'team-commerce:7');
  assert.equal(accepted.definitionVersion, 'v1');
  assert.equal(expired.status, 410);
  assert.equal(expired.body.code, 'REPORT_SNAPSHOT_EXPIRED');
  assert.deepEqual(Object.keys(expired).sort(), ['body','status']);
  assert.deepEqual(Object.keys(expired.body).sort(), ['code','fieldErrors','message','traceId']);
});

test('technical, grant, email and credit clocks have separate due dates and stop evidence', () => {
  const format = new Intl.DateTimeFormat('sv-SE', {timeZone: deadlines.zone, dateStyle:'short', timeStyle:'short'});
  const due = deadlines.clocks.map(c => [c.clock, format.format(new Date(c.due)), c.stopsAt]);
  assert.deepEqual(due, [
    ['technical-email','2026-12-09 12:00','HUMAN_TECH_REPLY'], ['grant-after-payment','2027-01-08 17:00','GRANT_CREATED'],
    ['refund-email','2026-12-17 23:59','EMAIL_RECEIVED'], ['refund-response','2026-12-15 17:30','STAFF_RESPONSE'],
    ['refund-credit','2026-12-24 17:30','MATCHED_ORIGINAL_METHOD_CREDIT'],
  ]);
  assert.deepEqual(deadlines.calendar.holidays, ['2027-01-01']);
  assert.deepEqual(deadlines.thresholds.map(r => r.eligible ?? r.extendMinutes), [false,true,false,0,2880]);
  assert.deepEqual(deadlines.email, {ticketDate:'2026-12-17', receivedDate:'2026-12-18', timely:false});
  assert.ok(deadlines.clocks.at(-1).doesNotStopAt.includes('00/06'));
  assert.equal(deadlines.credit.additionalPayouts, 0);
  assert.deepEqual(deadlines.unknownClock, {start:null,due:null,state:'UNKNOWN'});
});

test('fault compensation, regrade and approved correction keep independent histories', () => {
  assert.deepEqual(exam.compensation.map(c => [c.id,c.grantsAdded,c.outcome]), [
    ['RUNNING',0,'RESUME'],['FAULT',1,'ADJ-24'],['UNFLAGGED',0,'DENY'],['REFUNDED',0,'DENY'],
    ['DEVICE',0,'DENY'],['NOT_OPEN',0,'RELEASE_RESERVATION'],
  ]);
  assert.deepEqual(exam.compensation[1].tickets, ['HT-24','HT-25']);
  assert.equal(exam.retry.result.score, exam.retry.before.score);
  assert.equal(exam.retry.result.rules, exam.retry.before.rules);
  assert.equal(exam.retry.repeatScored, 'DENY');
  assert.deepEqual(exam.essay.retainedVersions, [exam.essay.duringReopen,exam.essay.afterFinalize]);
  assert.notEqual(exam.correction.approver, exam.correction.requester);
  assert.deepEqual(exam.correction.rows.map(r => r.afterApproval), [6,7,9]);
  assert.deepEqual(exam.correction.rows.map(r => [r.attempt,r.questionVersion,r.published,r.versionsAfterReplay]),
    [['LT-1','v1',7,2],['LT-2','v1',8,2],['LT-3','v2',9,1]]);
  assert.deepEqual(exam.ai[1], {available:false,source:null,category:'OTHER',score:null});
  assert.equal(exam.ai[0].source.id, 'AI-1');
});
