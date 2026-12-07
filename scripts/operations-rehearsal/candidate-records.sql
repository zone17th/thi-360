-- These rows model accepted work after upgrade. An old-schema backup cannot contain them.
BEGIN;
UPDATE attempt.attempt SET version=version+1, graded_at=now()
WHERE id='10800000-0000-4000-8000-000000000010';
SELECT attempt.capture_official_grade('10800000-0000-4000-8000-000000000010',
       '10800000-0000-4000-8000-000000000015','AUTOMATIC',false,NULL);
INSERT INTO support.ticket(id,owner_id,request_key,fingerprint,queue_id,category,channel,received_at)
VALUES ('10800000-0000-4000-8000-000000000016','10800000-0000-4000-8000-000000000002','roll-ticket',
    sha256('ticket'::bytea),gen_random_uuid(),'OTHER','WEB',now());
INSERT INTO support.message(id,ticket_id,author_id,kind,message_key,fingerprint,body,received_at)
VALUES ('10800000-0000-4000-8000-000000000017','10800000-0000-4000-8000-000000000016','10800000-0000-4000-8000-000000000002',
    'INITIAL','roll-message',sha256('message'::bytea),'Restore fixture',now());
INSERT INTO support.evidence(id,owner_id,intent_key,file_key,digest,media_type,byte_count,received_at,state,message_id)
VALUES ('10800000-0000-4000-8000-000000000018','10800000-0000-4000-8000-000000000002','roll-ticket','roll-file',
    decode(:'blob_digest','hex'),'image/png',:blob_size,now(),'READY','10800000-0000-4000-8000-000000000017');
INSERT INTO support.message_file(message_id,file_id)
VALUES ('10800000-0000-4000-8000-000000000017','10800000-0000-4000-8000-000000000018');
-- Revocation precedes byte erasure. The dump retains both rows and only the unfinished job.
INSERT INTO support.evidence(id,owner_id,intent_key,file_key,digest,media_type,byte_count,received_at,state,message_id)
SELECT extra.id::uuid,e.owner_id,e.intent_key,extra.key,e.digest,e.media_type,e.byte_count,e.received_at,'REVOKED',e.message_id
FROM support.evidence e CROSS JOIN (VALUES
 ('10800000-0000-4000-8000-000000000028','roll-queued'),('10800000-0000-4000-8000-000000000029','roll-erased')
) extra(id,key) WHERE e.id='10800000-0000-4000-8000-000000000018';
INSERT INTO support.message_file(message_id,file_id)
SELECT message_id,id FROM support.evidence WHERE file_key IN ('roll-queued','roll-erased');
INSERT INTO support.evidence_erasure(file_id) VALUES ('10800000-0000-4000-8000-000000000028');
-- A second order leaves the pre-upgrade, partially refunded order untouched.
INSERT INTO commerce.purchase_order(id,code,user_id,buyer_username,buyer_full_name,exam_id,exam_version_no,product_code,product_name,list_price_vnd,
    discount_applied,amount_due_vnd,attempts_granted,result_view,payment_method,state,paid_at,created_at,updated_at)
SELECT '10800000-0000-4000-8000-000000000020','ROLL-NEW',user_id,buyer_username,buyer_full_name,exam_id,exam_version_no,product_code,product_name,
    11000,discount_applied,11000,attempts_granted,result_view,payment_method,state,now(),now(),now() FROM commerce.purchase_order WHERE code='ROLL-108';
INSERT INTO commerce.payment(id,order_id,attempt_seq,txn_ref,vnp_create_date,vnp_expire_date,amount_vnd,state,created_at,updated_at)
VALUES ('10800000-0000-4000-8000-000000000021','10800000-0000-4000-8000-000000000020',1,'ROLLNEWPAY','20261202000000','20261202001000',11000,'SUCCEEDED',now(),now());
COMMIT;
