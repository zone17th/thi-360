from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from pending_refunds import inventory, read_queue, reconcile, write_queue


def row(n, state):
    return dict(id=f'refund-{n}', payment_id=f'payment-{n}', vnp_request_id=f'{n:032x}', amount_vnd=100*n, state=state)


class PendingRefunds(unittest.TestCase):
    def test_one_provider_receipt_cannot_identify_two_local_refunds_across_restore(self):
        pending=row(1,'UNKNOWN')
        ref=pending['vnp_request_id']
        for restored_state in ('PROCESSING','SUCCEEDED'):
            with self.subTest(state=restored_state):
                other=dict(row(2,restored_state),vnp_request_id=ref,amount_vnd=pending['amount_vnd'])
                calls=[]
                def lookup(key):
                    calls.append(key)
                    return 200,dict(requestId=key,amountVnd=100,providerState='RECEIVED')
                results=reconcile([pending],[other,row(3,'SUCCEEDED')],lookup)
                self.assertEqual(calls,[ref])
                self.assertEqual([(r['refundId'],r['paymentId'],r['fencedState'],r['restoredState']) for r in results],
                                 [('refund-1','payment-1','UNKNOWN',None),('refund-2','payment-2',None,restored_state)])
                self.assertEqual({(r['presence'],r['providerObservation'],r['decision']) for r in results},
                                 {('IDENTITY_CONFLICT','AMBIGUOUS','KEEP_CLOSED')})

    def test_queue_is_bound_to_the_fence_and_retains_processing_after_older_restore(self):
        old, late, settled = row(1, 'UNKNOWN'), row(2, 'PROCESSING'), row(3, 'SUCCEEDED')
        calls = []
        def lookup(ref):
            calls.append(ref)
            return 200, dict(requestId=ref,amountVnd=int(ref,16)*100,providerState='RECEIVED')
        with TemporaryDirectory() as d:
            path=Path(d)/'pending-refunds.json'
            digest=write_queue(path, 'test-project', 'cut-1', [settled, late, old])
            commands=read_queue(path,digest,'test-project','cut-1')
            self.assertEqual(commands,[old, late])
            entries=reconcile(commands,[settled,old],lookup)
            self.assertEqual(calls,[old['vnp_request_id'],late['vnp_request_id']])
            self.assertEqual([(r['presence'],r['restoredState'],r['decision']) for r in entries],
                             [('BOTH','UNKNOWN','KEEP_CLOSED'),('FENCE_ONLY',None,'KEEP_CLOSED')])
            with self.assertRaisesRegex(ValueError,'another cut'):read_queue(path,digest,'another','cut-1')
            path.write_bytes(path.read_bytes()+b' ')
            with self.assertRaisesRegex(ValueError,'checksum'):read_queue(path,digest,'test-project','cut-1')

    def test_lookup_failures_never_drop_later_commands_or_turn_into_a_send_decision(self):
        rows=[row(n,'PROCESSING') for n in range(1,7)]
        def lookup(ref):
            n=int(ref,16)
            if n==1:raise TimeoutError('provider unavailable')
            if n==2:return 404,None
            if n==3:return 409,None
            if n==4:return 200,dict(requestId=ref,amountVnd=401,providerState='RECEIVED')
            if n==5:return 200,dict(requestId=ref,amountVnd=500,providerState='PENDING')
            self.fail('missing provider ID must not be sent')
        rows[-1]['vnp_request_id']=None
        results=reconcile(inventory(rows[:4]),rows,lookup)
        self.assertEqual([r['providerObservation'] for r in results],
                         ['UNAVAILABLE','NOT_FOUND','AMBIGUOUS','MISMATCH','UNCONFIRMED','NO_USABLE_REFERENCE'])
        self.assertEqual(results[-1]['presence'],'RESTORE_ONLY')
        self.assertEqual({r['decision'] for r in results},{'KEEP_CLOSED'})

    def test_changed_amount_on_a_terminal_restore_preserves_both_observations(self):
        pending=row(1,'UNKNOWN')
        changed=dict(pending,amount_vnd=250,state='SUCCEEDED')
        reads=[]
        def lookup(ref):
            reads.append(ref)
            return 200,dict(requestId=ref,amountVnd=100,providerState='RECEIVED')
        results=reconcile([pending],[changed],lookup)
        self.assertEqual(len(reads),1)
        self.assertEqual({r['presence'] for r in results},{'IDENTITY_CONFLICT'})
        self.assertEqual({(r['amountVnd'],r['restoredState'],r['providerObservation']) for r in results},
                         {(100,None,'RECEIVED'),(250,'SUCCEEDED','MISMATCH')})
