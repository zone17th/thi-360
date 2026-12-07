-- Synthetic records on the old schema, including a score whose item has no issued MAPID snapshot.
BEGIN;
INSERT INTO commerce.payment(id,order_id,attempt_seq,txn_ref,vnp_create_date,vnp_expire_date,amount_vnd,state,is_duplicate,excess_reason,created_at,updated_at)
VALUES ('10800000-0000-4000-8000-000000000007','10800000-0000-4000-8000-000000000001',2,'ROLL108EXTRA','20261201000000','20261201001000',43000,'SUCCEEDED',true,'AFTER_COUNTED',now(),now());
INSERT INTO commerce.order_history(id,order_id,from_state,to_state,actor,reason,at)
VALUES ('10800000-0000-4000-8000-000000000008','10800000-0000-4000-8000-000000000001','PENDING_PAYMENT','PAID','SYSTEM','PAYMENT_SUCCEEDED:ROLL108PAY',now());
INSERT INTO attempt.attempt(id,user_id,exam_id,exam_version_no,entitlement_id,grant_id,exam_name,exam_kind_code,scope,timing,navigation_mode,
    seed,generation_token,state,result_view,practice_scoring,max_score,raw_score,display_score,result,graded_at)
VALUES ('10800000-0000-4000-8000-000000000010','10800000-0000-4000-8000-000000000002','10800000-0000-4000-8000-000000000003',1,
    gen_random_uuid(),gen_random_uuid(),'ROLL grade','HSA','PART','SHARED','SEQUENTIAL',1,gen_random_uuid(),'SCORED','SCORE','LINEAR',10,8,8,
    '{"practiceScoring":"LINEAR","scaleMax":10}','2026-12-01T10:00Z');
INSERT INTO attempt.attempt_part(id,attempt_id,part_code,part_name,ord,state,seed)
VALUES ('10800000-0000-4000-8000-000000000011','10800000-0000-4000-8000-000000000010','P','Part',0,'CLOSED',1);
INSERT INTO attempt.attempt_item(id,attempt_id,part_id,section_id,block_id,ord,unit_count,question_id,question_version_no,question_type,points_max,outcome,earned_points)
VALUES ('10800000-0000-4000-8000-000000000012','10800000-0000-4000-8000-000000000010','10800000-0000-4000-8000-000000000011',
    'S','B',0,1,gen_random_uuid(),1,'SINGLE_CHOICE',10,'CORRECT',8);
INSERT INTO audit.audit_event_archive(id,occurred_at,actor_type,module,action,target_type,target_id,outcome,trace_id)
VALUES ('10800000-0000-4000-8000-000000000013',now(),3,'commerce','PAYMENT_CONFIRMED','PAYMENT','10800000-0000-4000-8000-000000000004',1,'ROLL-SHARED'),
       ('10800000-0000-4000-8000-000000000014',now(),3,'commerce','ORDER_PAID','PURCHASE_ORDER','10800000-0000-4000-8000-000000000001',1,'ROLL-SHARED');
COMMIT;
