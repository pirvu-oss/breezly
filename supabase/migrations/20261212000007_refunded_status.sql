-- A dispute settled with a full refund ends here. Own file: a new enum value can't be used in the transaction that adds it.
alter type public.task_status add value if not exists 'refunded';
