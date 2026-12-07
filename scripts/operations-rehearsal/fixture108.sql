BEGIN;
INSERT INTO commerce.purchase_order(id,code,user_id,buyer_username,buyer_full_name,exam_id,exam_version_no,product_code,product_name,list_price_vnd,discount_applied,amount_due_vnd,attempts_granted,result_view,payment_method,state,paid_at,created_at,updated_at)
VALUES ('10800000-0000-4000-8000-000000000001','ROLL-108','10800000-0000-4000-8000-000000000002','roll-test','ROLL test','10800000-0000-4000-8000-000000000003',1,'ROLL-EXAM','ROLL test',100000,'NONE',100000,1,'SCORE','VNPAY','PAID',now(),now(),now());
INSERT INTO commerce.payment(id,order_id,attempt_seq,txn_ref,vnp_create_date,vnp_expire_date,amount_vnd,state,created_at,updated_at)
VALUES ('10800000-0000-4000-8000-000000000004','10800000-0000-4000-8000-000000000001',1,'ROLL108PAY','20261201000000','20261201001000',100000,'SUCCEEDED',now(),now());
INSERT INTO commerce.refund(id,order_id,payment_id,vnp_request_id,amount_vnd,kind,state,reason,verified_system_error,requested_by,requested_at,finished_at,idempotency_key,created_at,updated_at)
SELECT id::uuid,'10800000-0000-4000-8000-000000000001','10800000-0000-4000-8000-000000000004',request_id,amount,'API',state,'synthetic rehearsal',true,'ROLL',now(),CASE WHEN state='SUCCEEDED' THEN now() END,request_id,now(),now()
FROM (VALUES ('10800000-0000-4000-8000-000000000005','10800000000040008000000000000005',20000,'SUCCEEDED'),
             ('10800000-0000-4000-8000-000000000006','10800000000040008000000000000006',10000,'UNKNOWN')) AS commands(id,request_id,amount,state);
COMMIT;
