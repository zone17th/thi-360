-- Backup fixtures, not a backfill. Never assign a deadline to the legacy partial-refund order.
BEGIN;
INSERT INTO commerce.purchase_order(id,code,user_id,buyer_username,buyer_full_name,exam_id,exam_version_no,product_code,product_name,
    list_price_vnd,discount_applied,amount_due_vnd,attempts_granted,result_view,payment_method,state,paid_at,created_at,updated_at)
SELECT v.id::uuid,v.code,o.user_id,o.buyer_username,o.buyer_full_name,o.exam_id,o.exam_version_no,o.product_code,o.product_name,
    12000,'NONE',12000,1,'SCORE','VNPAY','PAID',v.paid::timestamptz,v.paid::timestamptz-interval '5 minutes',v.paid::timestamptz
FROM commerce.purchase_order o CROSS JOIN (VALUES
 ('10800000-0000-4000-8000-000000000030','ROLL-CLOCK-KNOWN','2026-12-31T09:30:00Z'),
 ('10800000-0000-4000-8000-000000000040','ROLL-CLOCK-MISSING','2027-12-31T09:30:00Z')
) v(id,code,paid) WHERE o.code='ROLL-108';
INSERT INTO commerce.purchase_order_item(id,order_id,exam_id,exam_version_no,exam_code,exam_name,option_codes,attempts_granted,benefits,result_view,position)
SELECT gen_random_uuid(),id,exam_id,exam_version_no,product_code,product_name,option_codes,attempts_granted,benefits,result_view,1
FROM commerce.purchase_order WHERE code IN ('ROLL-CLOCK-KNOWN','ROLL-CLOCK-MISSING');
INSERT INTO commerce.payment(id,order_id,attempt_seq,txn_ref,vnp_create_date,vnp_expire_date,amount_vnd,state,created_at,updated_at)
SELECT v.payment::uuid,o.id,1,o.code||'-PAY',to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYYMMDDHH24MISS'),
    to_char((o.created_at+interval '15 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYYMMDDHH24MISS'),o.amount_due_vnd,'SUCCEEDED',o.created_at,o.paid_at
FROM commerce.purchase_order o JOIN (VALUES
 ('ROLL-CLOCK-KNOWN','10800000-0000-4000-8000-000000000031'),('ROLL-CLOCK-MISSING','10800000-0000-4000-8000-000000000041')
) v(code,payment) ON v.code=o.code;
INSERT INTO commerce.purchase_grant_clock(order_id,payment_id,received_at,rule_version,due_at,calendars,missing_year)
SELECT o.id,p.id,o.paid_at,'VERIFIED_PAYMENT_48H_V1',
    CASE WHEN o.code='ROLL-CLOCK-KNOWN' THEN '2027-01-08T10:00:00Z'::timestamptz END,
    CASE WHEN o.code='ROLL-CLOCK-KNOWN' THEN '{"2026":{"source":"fixture","version":"vn-26"},"2027":{"source":"fixture","version":"vn-27"}}'::jsonb ELSE '{}'::jsonb END,
    CASE WHEN o.code='ROLL-CLOCK-MISSING' THEN 2028 END
FROM commerce.purchase_order o JOIN commerce.payment p ON p.order_id=o.id WHERE o.code IN ('ROLL-CLOCK-KNOWN','ROLL-CLOCK-MISSING');
INSERT INTO commerce.entitlement(id,user_id,exam_id,source,attempts_total)
SELECT '10800000-0000-4000-8000-000000000032',user_id,exam_id,'PURCHASE',1 FROM commerce.purchase_order WHERE code='ROLL-CLOCK-KNOWN';
INSERT INTO commerce.entitlement_grant(id,entitlement_id,kind,order_id,order_code,exam_id,attempts,benefits,result_view,exam_version_no,granted_at,granted_by)
SELECT '10800000-0000-4000-8000-000000000033','10800000-0000-4000-8000-000000000032','PURCHASE',id,code,exam_id,1,benefits,result_view,
    exam_version_no,'2027-01-08T10:01:00Z','SYSTEM' FROM commerce.purchase_order WHERE code='ROLL-CLOCK-KNOWN';
UPDATE commerce.purchase_order SET state='FULFILLED',fulfilled_at='2027-01-08T10:01:00Z',updated_at='2027-01-08T10:01:00Z' WHERE code='ROLL-CLOCK-KNOWN';
COMMIT;
