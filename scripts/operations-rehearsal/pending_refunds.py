"""Read-only reconciliation. Keep the handoff outside either database being restored."""
import hashlib
import json
import os
import re
import subprocess


PENDING = {'PROCESSING', 'UNKNOWN'}
IDENTITY = ('id', 'payment_id', 'vnp_request_id', 'amount_vnd')


def inventory(rows):
    return sorted(({key: row[key] for key in (*IDENTITY, 'state')}
                   for row in rows if row['state'] in PENDING), key=lambda row: row['id'])


def write_queue(path, project, fenced_at, rows):
    document = dict(format=1, project=project, fencedAt=fenced_at, commands=inventory(rows))
    raw = (json.dumps(document, sort_keys=True, indent=2) + '\n').encode()
    with path.open('xb') as f:
        f.write(raw)
        f.flush()
        os.fsync(f.fileno())
    return hashlib.sha256(raw).hexdigest()


def read_queue(path, digest, project, fenced_at):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError('Pre-restore refund queue checksum mismatch')
    doc = json.loads(raw)
    if (doc.get('format'), doc.get('project'), doc.get('fencedAt')) != (1, project, fenced_at):
        raise ValueError('Pre-restore refund queue belongs to another cut')
    return doc['commands']


def reconcile(fenced, restored, lookup):
    """Look up original references only. A receipt is not a confirmed refund."""
    def keyed(rows):
        return {tuple(row[k] for k in IDENTITY): row for row in rows}
    def usable(ref):
        return isinstance(ref, str) and re.fullmatch(r'[0-9a-f]{32}', ref) is not None
    before, after = keyed(fenced), keyed(restored)
    pending = before.keys() | keyed(inventory(restored)).keys()
    # A changed identity under the same refund ID is not a missing row. Retain
    # both observations even when the restored row is already marked terminal.
    fenced_ids = {k[0] for k in before}
    pending.update(k for k in after if k[0] in fenced_ids)
    # A restored terminal row can also claim the reference of an in-flight refund
    # under another ID. Include it even though it is absent from the pending queue.
    pending_refs = {k[2] for k in pending if usable(k[2])}
    pending.update(k for k in after if k[2] in pending_refs)
    identities, reference_owners = {}, {}
    for key in pending:
        identities.setdefault(key[0], set()).add(key)
        if usable(key[2]):
            reference_owners.setdefault(key[2], set()).add(key[0])
    replies, result = {}, []
    for key in sorted(pending, key=lambda k: tuple(map(str, k))):
        refund, payment, reference, amount = key
        state_before = before.get(key, {}).get('state')
        state_after = after.get(key, {}).get('state')
        shared_ref = len(reference_owners.get(reference, ())) > 1
        if not usable(reference):
            observation = 'NO_USABLE_REFERENCE'
        else:
            if reference not in replies:
                try:
                    replies[reference] = lookup(reference)
                except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
                    replies[reference] = (None, None)
            status, body = replies[reference]
            if status == 404:
                observation = 'NOT_FOUND'
            elif status == 409:
                observation = 'AMBIGUOUS'
            elif status != 200:
                observation = 'UNAVAILABLE'
            elif (not isinstance(body, dict) or body.get('requestId') != reference
                  or type(body.get('amountVnd')) is not int or body['amountVnd'] != amount):
                observation = 'MISMATCH'
            elif body.get('providerState') != 'RECEIVED':
                observation = 'UNCONFIRMED'
            elif shared_ref:
                observation = 'AMBIGUOUS'
            else:
                observation = 'RECEIVED'
        presence = ('IDENTITY_CONFLICT' if shared_ref or len(identities[refund]) > 1 else 'BOTH' if key in before and key in after
                    else 'FENCE_ONLY' if key in before else 'RESTORE_ONLY')
        result.append(dict(refundId=refund, paymentId=payment, requestId=reference, amountVnd=amount, presence=presence,
                           fencedState=state_before, restoredState=state_after, providerObservation=observation,
                           decision='KEEP_CLOSED'))
    return result
