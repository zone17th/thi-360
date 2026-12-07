"""Snapshot both the frozen receipt and the records the desk uses to report actual issuance."""
from datetime import datetime

def uid(n):
    return f'10800000-0000-4000-8000-{n:012d}'

SECTIONS = {
    'grantClocks': """select order_id,payment_id,received_at,due_at,calendars,rule_version,missing_year
                       from commerce.purchase_grant_clock""",
    'purchasedItems': """select i.id item_id,i.order_id,i.exam_id,o.user_id,g.id grant_id,g.granted_at,e.id entitlement_id
        from commerce.purchase_order o join commerce.purchase_order_item i on i.order_id=o.id
        left join commerce.entitlement_grant g on g.order_id=i.order_id and g.exam_id=i.exam_id and g.kind='PURCHASE'
        left join commerce.entitlement e on e.id=g.entitlement_id and e.user_id=o.user_id and e.exam_id=i.exam_id"""
}

def verify(state):
    clocks={r['order_id']:r for r in state['grantClocks']}
    if set(clocks)!={uid(30),uid(40)} or len(state['grantClocks'])!=2:
        raise ValueError('Missing, duplicated or inferred purchase grant clock')
    payments={r['id']:r for r in state['payments']}
    for n,start in ((30,'2026-12-31T09:30:00+00:00'),(40,'2027-12-31T09:30:00+00:00')):
        r=clocks[uid(n)]
        p=payments.get(r['payment_id'])
        if not (p and p['order_id']==r['order_id'] and p['id']==uid(n+1) and p['state']=='SUCCEEDED' and not p['is_duplicate']
                and r['rule_version']=='VERIFIED_PAYMENT_48H_V1' and datetime.fromisoformat(r['received_at'])==datetime.fromisoformat(start)):
            raise ValueError('Changed payment source or frozen grant-clock rule')
    known,missing=clocks[uid(30)],clocks[uid(40)]
    if not (known['due_at'] and datetime.fromisoformat(known['due_at'])==datetime.fromisoformat('2027-01-08T10:00:00+00:00')
            and known['missing_year'] is None and known['calendars']=={str(y):{'version':v,'source':'fixture'} for y,v in [(2026,'vn-26'),(2027,'vn-27')]}):
        raise ValueError('Changed frozen grant deadline or calendar')
    if (missing['due_at'],missing['missing_year'],missing['calendars'])!=(None,2028,{}):
        raise ValueError('Unknown grant deadline changed')
    orders={r['order_id']:r for r in state['purchasedItems'] if r['order_id'] in clocks}
    if set(orders)!=set(clocks) or sum(r['order_id'] in clocks for r in state['purchasedItems'])!=2:
        raise ValueError('Missing order items for grant-clock fixtures')
    late,waiting=orders[uid(30)],orders[uid(40)]
    if not (late['grant_id']==uid(33) and late['entitlement_id']==uid(32) and late['granted_at']
            and datetime.fromisoformat(late['granted_at'])==datetime.fromisoformat('2027-01-08T10:01:00+00:00')
            and waiting['grant_id'] is None and waiting['granted_at'] is None):
        raise ValueError('Changed actual purchase grant')
